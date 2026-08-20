const express = require('express');
const crypto = require('crypto');
const { Couple, CoupleMember, User } = require('../../models');
const { requireAuth } = require('../../middleware/auth');
const { redeemLimiter } = require('../../middleware/rateLimits');
const { asyncHandler } = require('../../middleware/error');
const { unlockFreeTiers, ensureThread, getActiveCoupleForUser } = require('../../services/couples');
const env = require('../../config/env');

const router = express.Router();
router.use(requireAuth);

function inviteCode() {
  return crypto.randomBytes(5).toString('hex').slice(0, 8).toUpperCase();
}

async function serializeCouple(couple, userId) {
  const members = await CoupleMember.findAll({
    where: { couple_id: couple.id },
    include: [{ model: User, attributes: ['id', 'display_name', 'email'] }],
  });
  return {
    id: couple.id,
    status: couple.status,
    invite_code: couple.invite_code,
    invite_code_expires_at: couple.invite_code_expires_at,
    current_tier_id: couple.current_tier_id,
    streak_days: couple.streak_days,
    last_active_at: couple.last_active_at,
    unlink_requested_by: couple.unlink_requested_by,
    unlink_requested_at: couple.unlink_requested_at,
    members: members.map((m) => ({
      user_id: m.user_id,
      accepted_at: m.accepted_at,
      display_name: m.User?.display_name,
      is_me: String(m.user_id) === String(userId),
    })),
  };
}

router.post(
  '/invite',
  asyncHandler(async (req, res) => {
    const existing = await getActiveCoupleForUser(req.user.id);
    if (existing && existing.status !== 'unlinked') {
      return res.json(await serializeCouple(existing, req.user.id));
    }
    const couple = await Couple.create({
      invite_code: inviteCode(),
      invite_code_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      status: 'pending',
    });
    await CoupleMember.create({
      couple_id: couple.id,
      user_id: req.user.id,
      accepted_at: new Date(),
      role: 'member',
    });
    res.status(201).json(await serializeCouple(couple, req.user.id));
  })
);

router.post(
  '/redeem',
  redeemLimiter,
  asyncHandler(async (req, res) => {
    const code = String(req.body.code || '').toUpperCase();
    const couple = await Couple.findOne({ where: { invite_code: code } });
    if (!couple) return res.status(404).json({ error: 'invalid_code' });
    if (couple.invite_code_expires_at && new Date(couple.invite_code_expires_at) < new Date()) {
      return res.status(400).json({ error: 'code_expired' });
    }
    const members = await CoupleMember.findAll({ where: { couple_id: couple.id } });
    if (members.some((m) => String(m.user_id) === String(req.user.id))) {
      return res.json(await serializeCouple(couple, req.user.id));
    }
    if (members.length >= 2) return res.status(400).json({ error: 'couple_full' });
    await CoupleMember.create({
      couple_id: couple.id,
      user_id: req.user.id,
      accepted_at: null,
      role: 'member',
    });
    res.json(await serializeCouple(await couple.reload(), req.user.id));
  })
);

router.post(
  '/accept',
  asyncHandler(async (req, res) => {
    const couple = await getActiveCoupleForUser(req.user.id);
    if (!couple) return res.status(404).json({ error: 'no_couple' });
    const me = await CoupleMember.findOne({
      where: { couple_id: couple.id, user_id: req.user.id },
    });
    me.accepted_at = new Date();
    await me.save();
    const members = await CoupleMember.findAll({ where: { couple_id: couple.id } });
    if (members.length === 2 && members.every((m) => m.accepted_at)) {
      couple.status = 'active';
      await couple.save();
      await ensureThread(couple.id);
      await unlockFreeTiers(couple.id);
    }
    res.json(await serializeCouple(await couple.reload(), req.user.id));
  })
);

router.get(
  '/me',
  asyncHandler(async (req, res) => {
    const couple = await getActiveCoupleForUser(req.user.id);
    if (!couple) return res.json({ couple: null });
    res.json({ couple: await serializeCouple(couple, req.user.id) });
  })
);

router.post(
  '/unlink/request',
  asyncHandler(async (req, res) => {
    const couple = await getActiveCoupleForUser(req.user.id);
    if (!couple) return res.status(404).json({ error: 'no_couple' });
    couple.unlink_requested_by = req.user.id;
    couple.unlink_requested_at = new Date();
    await couple.save();
    res.json(await serializeCouple(couple, req.user.id));
  })
);

router.post(
  '/unlink/confirm',
  asyncHandler(async (req, res) => {
    const couple = await getActiveCoupleForUser(req.user.id);
    if (!couple || !couple.unlink_requested_at) {
      return res.status(400).json({ error: 'no_unlink_request' });
    }
    const hours = (Date.now() - new Date(couple.unlink_requested_at).getTime()) / 36e5;
    if (hours < env.unlinkCooldownHours && String(couple.unlink_requested_by) === String(req.user.id)) {
      return res.status(400).json({ error: 'cooldown', hoursLeft: env.unlinkCooldownHours - hours });
    }
    couple.status = 'unlinked';
    await couple.save();
    res.json(await serializeCouple(couple, req.user.id));
  })
);

module.exports = router;
