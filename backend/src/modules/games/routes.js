const express = require('express');
const { GameType, GameSession, GameSessionEvent, CoupleTierUnlock, Tier } = require('../../models');
const { requireAuth } = require('../../middleware/auth');
const { asyncHandler } = require('../../middleware/error');
const { requireCoupleMember, bumpStreak } = require('../../services/couples');
const { consentGate } = require('../../services/consentGate');
const { getMechanic } = require('../../mechanics');
const { getIo } = require('../../sockets/io');

const types = express.Router();
types.use(requireAuth);

types.get(
  '/',
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id);
    const unlocks = await CoupleTierUnlock.findAll({
      where: { couple_id: couple.id },
      include: [Tier],
    });
    const maxLevel = unlocks.reduce((m, u) => Math.max(m, u.Tier?.level || 0), 0);
    const games = await GameType.findAll({ where: { is_active: true } });
    res.json({
      game_types: games,
      unlocked_max_level: maxLevel,
    });
  })
);

const sessions = express.Router();
sessions.use(requireAuth);

async function loadSession(id, userId) {
  const couple = await requireCoupleMember(userId);
  const session = await GameSession.findOne({
    where: { id, couple_id: couple.id },
    include: [GameType],
  });
  if (!session) {
    const err = new Error('not_found');
    err.status = 404;
    throw err;
  }
  return { session, couple };
}

sessions.post(
  '/',
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id);
    const gate = await consentGate(req.user, couple);
    if (!gate.ok) return res.status(403).json(gate);
    const gameType = await GameType.findByPk(req.body.game_type_id);
    if (!gameType || !gameType.is_active) return res.status(404).json({ error: 'unknown_game' });
    const session = await GameSession.create({
      couple_id: couple.id,
      game_type_id: gameType.id,
      mode: req.body.mode === 'sync' ? 'sync' : 'async',
      status: req.body.scheduled_for ? 'active' : 'active',
      scheduled_for: req.body.scheduled_for || null,
    });
    await bumpStreak(couple);
    const io = getIo();
    if (io) io.to(`couple:${couple.id}`).emit('session:started', { id: session.id });
    res.status(201).json({ session, game_type: gameType });
  })
);

sessions.get(
  '/',
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id);
    const list = await GameSession.findAll({
      where: { couple_id: couple.id },
      include: [GameType],
      order: [['id', 'DESC']],
      limit: 50,
    });
    res.json({ sessions: list });
  })
);

sessions.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const { session } = await loadSession(req.params.id, req.user.id);
    const events = await GameSessionEvent.findAll({
      where: { session_id: session.id },
      order: [['id', 'ASC']],
    });
    res.json({ session, events, mechanic: session.GameType.mechanic });
  })
);

sessions.post(
  '/:id/next',
  asyncHandler(async (req, res) => {
    const { session, couple } = await loadSession(req.params.id, req.user.id);
    if (couple.status === 'paused' || session.status === 'paused') {
      return res.status(403).json({ error: 'paused' });
    }
    const mechanic = getMechanic(session.GameType.mechanic);
    const result = await mechanic.serve({ session, user: req.user, couple });
    const io = getIo();
    if (io) io.to(`couple:${couple.id}`).emit('session:next', { sessionId: session.id, result });
    res.json(result);
  })
);

sessions.post(
  '/:id/events',
  asyncHandler(async (req, res) => {
    const { session, couple } = await loadSession(req.params.id, req.user.id);
    const type = req.body.event_type;
    if (!['responded', 'skipped', 'reacted', 'completed'].includes(type)) {
      return res.status(400).json({ error: 'bad_event' });
    }
    if (type !== 'skipped' && (couple.status === 'paused' || session.status === 'paused')) {
      return res.status(403).json({ error: 'paused' });
    }
    const event = await GameSessionEvent.create({
      session_id: session.id,
      content_item_id: req.body.content_item_id || null,
      acted_by: req.user.id,
      event_type: type,
      response_body: req.body.response_body || null,
    });
    const mechanic = getMechanic(session.GameType.mechanic);
    const extra = await mechanic.onEvent({ session, user: req.user, couple }, event);
    const io = getIo();
    if (io) {
      io.to(`couple:${couple.id}`).emit('session:event', {
        sessionId: session.id,
        event_type: type,
        skipped: type === 'skipped',
        extra,
      });
    }
    res.json({ event, extra });
  })
);

sessions.post(
  '/:id/complete',
  asyncHandler(async (req, res) => {
    const { session, couple } = await loadSession(req.params.id, req.user.id);
    session.status = 'completed';
    session.ended_at = new Date();
    await session.save();
    await GameSessionEvent.create({
      session_id: session.id,
      acted_by: req.user.id,
      event_type: 'completed',
    });
    const io = getIo();
    if (io) io.to(`couple:${couple.id}`).emit('session:completed', { id: session.id });
    res.json({ session });
  })
);

module.exports = { gameTypesRouter: types, sessionsRouter: sessions };
