const express = require('express');
const crypto = require('crypto');
const { Couple, CoupleMember, User } = require('../../models');
const { requireAuth } = require('../../middleware/auth');
const { redeemLimiter } = require('../../middleware/rateLimits');
const { asyncHandler } = require('../../middleware/error');
const { unlockFreeTiers, ensureThread, getActiveCoupleForUser } = require('../../services/couples');
const { describeUnlink, unlinkConfirmDecision } = require('../../services/unlink');
const { describeTogether, normalizeBondType, parseDateOnly, daysTogether } = require('../../services/together');
const { getIo } = require('../../sockets/io');
const env = require('../../config/env');
const { z } = require('zod');

function emitToPartner(coupleId, requesterId, event, payload) {
  const io = getIo();
  if (!io) return;
  CoupleMember.findAll({ where: { couple_id: coupleId } }).then((members) => {
    for (const m of members) {
      if (String(m.user_id) === String(requesterId)) continue;
      io.to(`user:${m.user_id}`).emit(event, payload);
    }
  }).catch(() => {});
}

const router = express.Router();
router.use(requireAuth);

function inviteCode() {
  return crypto.randomBytes(5).toString('hex').slice(0, 8).toUpperCase();
}

async function serializeCouple(couple, userId) {
  const members = await CoupleMember.findAll({
    where: { couple_id: couple.id },
    include: [{ model: User, attributes: ['id', 'display_name', 'email', 'avatar_key'] }],
  });
  const unlink = describeUnlink(couple, userId, env.unlinkCooldownHours);
  return {
    id: couple.id,
    status: couple.status,
    invite_code: couple.invite_code,
    invite_code_expires_at: couple.invite_code_expires_at,
    current_tier_id: couple.current_tier_id,
    streak_days: couple.streak_days,
    last_active_at: couple.last_active_at,
    together: describeTogether(couple),
    unlink_requested_by: couple.unlink_requested_by,
    unlink_requested_at: couple.unlink_requested_at,
    unlink,
    members: members.map((m) => ({
      user_id: m.user_id,
      accepted_at: m.accepted_at,
      display_name: m.User?.display_name,
      avatar_key: m.User?.avatar_key || null,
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

const togetherBody = z.object({
  bond_type: z.enum(['dating', 'engaged', 'married']).optional(),
  together_since: z.string().nullable().optional(),
});

router.put(
  '/together',
  asyncHandler(async (req, res) => {
    const couple = await getActiveCoupleForUser(req.user.id);
    if (!couple) return res.status(404).json({ error: 'no_couple' });
    const parsed = togetherBody.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: 'validation' });
    if (parsed.data.bond_type) {
      const bond = normalizeBondType(parsed.data.bond_type);
      if (!bond) return res.status(400).json({ error: 'invalid_bond_type' });
      couple.bond_type = bond;
    }
    if (parsed.data.together_since !== undefined) {
      if (parsed.data.together_since === null || parsed.data.together_since === '') {
        couple.together_since = null;
      } else {
        const since = parseDateOnly(parsed.data.together_since);
        if (!since || daysTogether(since) == null) {
          return res.status(400).json({ error: 'invalid_together_date' });
        }
        couple.together_since = since;
        if (!couple.bond_type) couple.bond_type = 'dating';
      }
    }
    await couple.save();
    const payload = await serializeCouple(couple, req.user.id);
    const io = getIo();
    if (io) io.to(`couple:${couple.id}`).emit('couple:together-updated', payload.together);
    res.json({ couple: payload });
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
    emitToPartner(couple.id, req.user.id, 'couple:unlink-requested', {
      couple_id: couple.id,
      requested_by: req.user.id,
      requested_by_name: req.user.display_name,
    });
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
    const decision = unlinkConfirmDecision({
      requestedBy: couple.unlink_requested_by,
      requestedAt: couple.unlink_requested_at,
      actorId: req.user.id,
      cooldownHours: env.unlinkCooldownHours,
    });
    if (!decision.ok) {
      return res.status(400).json({ error: decision.error, hoursLeft: decision.hoursLeft });
    }
    couple.status = 'unlinked';
    await couple.save();
    emitToPartner(couple.id, req.user.id, 'couple:unlinked', { couple_id: couple.id });
    res.json(await serializeCouple(couple, req.user.id));
  })
);

module.exports = router;
