const express = require('express');
const {
  BoundaryCategory,
  UserBoundaryPreference,
  CoupleBoundaryResolution,
  SafeWordEvent,
  GameSession,
  MoodCheckin,
  CoupleMember,
  User,
} = require('../../models');
const { requireAuth } = require('../../middleware/auth');
const { asyncHandler } = require('../../middleware/error');
const { requireCoupleMember, bumpStreak } = require('../../services/couples');
const { recomputeCoupleResolutions } = require('../../services/boundaryResolve');
const { getIo } = require('../../sockets/io');
const env = require('../../config/env');
const { isReconsentRequired } = require('../../services/boundaryResolve');
const { canPauseCouple, resumeStatusFromMembers } = require('../../services/coupleStatus');

const router = express.Router();
router.use(requireAuth);

router.get(
  '/categories',
  asyncHandler(async (req, res) => {
    const categories = await BoundaryCategory.findAll({
      where: { is_active: true },
      order: [['sort_order', 'ASC']],
    });
    res.json({ categories });
  })
);

router.get(
  '/me',
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id);
    const prefs = await UserBoundaryPreference.findAll({
      where: { user_id: req.user.id, couple_id: couple.id },
    });
    const legal = await BoundaryCategory.findOne({ where: { slug: 'legal_ack' } });
    const legalPref = legal
      ? prefs.find((p) => String(p.category_id) === String(legal.id))
      : null;
    res.json({
      preferences: prefs,
      reconsent_required: isReconsentRequired(legalPref?.updated_at, env.consentRenewalDays),
    });
  })
);

router.put(
  '/me',
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id);
    const answers = req.body.answers || [];
    for (const a of answers) {
      await UserBoundaryPreference.upsert({
        user_id: req.user.id,
        couple_id: couple.id,
        category_id: a.category_id,
        answer: a.answer,
      });
    }
    await recomputeCoupleResolutions(couple.id);
    const prefs = await UserBoundaryPreference.findAll({
      where: { user_id: req.user.id, couple_id: couple.id },
    });
    res.json({ preferences: prefs });
  })
);

router.get(
  '/resolved',
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id);
    const rows = await CoupleBoundaryResolution.findAll({ where: { couple_id: couple.id } });
    res.json({ resolutions: rows });
  })
);

const safety = express.Router();
safety.use(requireAuth);

safety.post(
  '/pause',
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id);
    if (!canPauseCouple(couple.status)) {
      return res.status(400).json({ error: 'couple_not_active', code: 'couple_not_active' });
    }
    const event = await SafeWordEvent.create({
      couple_id: couple.id,
      triggered_by: req.user.id,
      session_id: req.body.session_id || null,
    });
    couple.status = 'paused';
    await couple.save();
    await GameSession.update(
      { status: 'paused' },
      { where: { couple_id: couple.id, status: 'active' } }
    );
    const io = getIo();
    if (io) io.to(`couple:${couple.id}`).emit('safety:paused', { by: req.user.id });
    res.json({ ok: true, event });
  })
);

safety.post(
  '/resume',
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id);
    if (couple.status !== 'paused') {
      return res.json({ ok: true, status: couple.status });
    }
    const open = await SafeWordEvent.findOne({
      where: { couple_id: couple.id, resumed_at: null },
      order: [['id', 'DESC']],
    });
    if (open) {
      open.resumed_at = new Date();
      await open.save();
    }
    const members = await CoupleMember.findAll({ where: { couple_id: couple.id } });
    const nextStatus = resumeStatusFromMembers(members);
    couple.status = nextStatus;
    await couple.save();
    if (nextStatus === 'active') {
      await GameSession.update(
        { status: 'active' },
        { where: { couple_id: couple.id, status: 'paused' } }
      );
    }
    const io = getIo();
    if (io) io.to(`couple:${couple.id}`).emit('safety:resumed', { by: req.user.id, status: nextStatus });
    res.json({ ok: true, status: nextStatus });
  })
);

const mood = express.Router();
mood.use(requireAuth);

const MOODS = ['low_energy', 'playful', 'romantic', 'spicy'];

function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

function presentMood(row) {
  return {
    user_id: row.user_id,
    display_name: row.User?.display_name || null,
    mood: row.mood,
    checkin_date: row.checkin_date,
  };
}

mood.get(
  '/',
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id);
    const rows = await MoodCheckin.findAll({
      where: { couple_id: couple.id, checkin_date: todayUtc() },
      include: [{ model: User, attributes: ['id', 'display_name'] }],
    });
    res.json({ date: todayUtc(), checkins: rows.map(presentMood) });
  })
);

mood.post(
  '/',
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id);
    if (!MOODS.includes(req.body.mood)) {
      return res.status(400).json({ error: 'validation' });
    }
    const today = todayUtc();
    const existing = await MoodCheckin.findOne({
      where: { user_id: req.user.id, couple_id: couple.id, checkin_date: today },
    });
    const row = existing
      ? await existing.update({ mood: req.body.mood })
      : await MoodCheckin.create({
          user_id: req.user.id,
          couple_id: couple.id,
          mood: req.body.mood,
          checkin_date: today,
        });
    await bumpStreak(couple);
    const payload = {
      user_id: req.user.id,
      display_name: req.user.display_name,
      mood: row.mood,
      checkin_date: today,
    };
    const io = getIo();
    if (io) io.to(`couple:${couple.id}`).emit('mood:updated', payload);
    res.json({ checkin: payload });
  })
);

module.exports = { boundariesRouter: router, safetyRouter: safety, moodRouter: mood };
