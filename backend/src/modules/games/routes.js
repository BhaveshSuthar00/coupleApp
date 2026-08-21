const express = require('express');
const { GameType, GameSession, GameSessionEvent, CoupleTierUnlock, Tier, User } = require('../../models');
const { requireAuth, requireVerifiedEmail } = require('../../middleware/auth');
const { asyncHandler } = require('../../middleware/error');
const { requirePairedCouple, bumpStreak } = require('../../services/couples');
const { consentGate, assertCanAccessPaidTier } = require('../../services/consentGate');
const { describeGameAvailability } = require('../../services/contentFilter');
const { getMechanic, presentSessionEvents } = require('../../mechanics');
const { getIo } = require('../../sockets/io');
const { liveInvitePayload } = require('../../services/liveSession');
const { playsInChat } = require('../../services/gameKind');

const types = express.Router();
types.use(requireAuth, requireVerifiedEmail);

types.get(
  '/',
  asyncHandler(async (req, res) => {
    const couple = await requirePairedCouple(req.user.id);
    const unlocks = await CoupleTierUnlock.findAll({
      where: { couple_id: couple.id },
      include: [Tier],
    });
    const maxLevel = unlocks.reduce((m, u) => Math.max(m, u.Tier?.level || 0), 0);
    const games = await GameType.findAll({ where: { is_active: true } });
    const game_types = [];
    for (const g of games) {
      const avail = await describeGameAvailability(couple.id, g.id);
      game_types.push({
        ...g.toJSON(),
        ...avail,
        plays_in_chat: playsInChat(g.mechanic),
      });
    }
    res.json({
      game_types,
      unlocked_max_level: maxLevel,
    });
  })
);

const sessions = express.Router();
sessions.use(requireAuth, requireVerifiedEmail);

async function loadSession(id, userId) {
  const couple = await requirePairedCouple(userId);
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

async function findPendingLive(coupleId) {
  return GameSession.findOne({
    where: { couple_id: coupleId, mode: 'sync', status: 'pending' },
    include: [GameType],
    order: [['id', 'DESC']],
  });
}

sessions.post(
  '/',
  asyncHandler(async (req, res) => {
    const couple = await requirePairedCouple(req.user.id);
    const gate = await consentGate(req.user, couple);
    if (!gate.ok) return res.status(403).json(gate);
    const gameType = await GameType.findByPk(req.body.game_type_id);
    if (!gameType || !gameType.is_active) return res.status(404).json({ error: 'unknown_game' });
    const avail = await describeGameAvailability(couple.id, gameType.id);
    if (!avail.playable) {
      if (avail.lock_reason === 'paid_required') {
        const paid = await assertCanAccessPaidTier(couple);
        if (!paid) {
          return res.status(403).json({ ok: false, error: 'paid_required', code: 'paid_required' });
        }
      }
      return res.status(403).json({ ok: false, error: 'no_eligible_content', code: 'no_eligible_content' });
    }
    const chatGame = playsInChat(gameType.mechanic);
    const live = req.body.mode === 'sync' && !chatGame;
    if (live) {
      await GameSession.update(
        { status: 'abandoned', ended_at: new Date() },
        { where: { couple_id: couple.id, mode: 'sync', status: 'pending' } }
      );
    }
    const session = await GameSession.create({
      couple_id: couple.id,
      game_type_id: gameType.id,
      host_user_id: req.user.id,
      mode: live ? 'sync' : 'async',
      status: live ? 'pending' : 'active',
      scheduled_for: req.body.scheduled_for || null,
    });
    if (!live) await bumpStreak(couple);
    const io = getIo();
    if (io) {
      if (live) {
        io.to(`couple:${couple.id}`).emit(
          'session:invite',
          liveInvitePayload(session, gameType, req.user)
        );
      } else {
        io.to(`couple:${couple.id}`).emit('session:started', {
          id: session.id,
          game_type_id: gameType.id,
          game_name: gameType.name,
          mechanic: gameType.mechanic,
          slug: gameType.slug,
          plays_in_chat: chatGame,
          mode: 'async',
        });
      }
    }
    res.status(201).json({
      session,
      game_type: gameType,
      waiting_for_partner: live,
    });
  })
);

sessions.get(
  '/',
  asyncHandler(async (req, res) => {
    const couple = await requirePairedCouple(req.user.id);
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
  '/live-invite',
  asyncHandler(async (req, res) => {
    const couple = await requirePairedCouple(req.user.id);
    const session = await findPendingLive(couple.id);
    if (!session) return res.json({ invite: null });
    const host = session.host_user_id
      ? await User.findByPk(session.host_user_id, { attributes: ['id', 'display_name'] })
      : null;
    res.json({
      invite: {
        ...liveInvitePayload(session, session.GameType, host),
        is_host: String(session.host_user_id) === String(req.user.id),
      },
    });
  })
);

sessions.post(
  '/:id/join',
  asyncHandler(async (req, res) => {
    const { session, couple } = await loadSession(req.params.id, req.user.id);
    if (session.mode !== 'sync' || session.status !== 'pending') {
      return res.status(400).json({ error: 'no_live_invite', code: 'no_live_invite' });
    }
    if (String(session.host_user_id) === String(req.user.id)) {
      return res.status(400).json({ error: 'already_host', code: 'already_host' });
    }
    session.status = 'active';
    await session.save();
    await bumpStreak(couple);
    const io = getIo();
    if (io) {
      io.to(`couple:${couple.id}`).emit('session:live-ready', {
        id: session.id,
        game_type_id: session.game_type_id,
        game_name: session.GameType?.name,
      });
    }
    res.json({ session, ready: true });
  })
);

sessions.post(
  '/:id/decline',
  asyncHandler(async (req, res) => {
    const { session, couple } = await loadSession(req.params.id, req.user.id);
    if (session.status !== 'pending') {
      return res.status(400).json({ error: 'no_live_invite', code: 'no_live_invite' });
    }
    session.status = 'abandoned';
    session.ended_at = new Date();
    await session.save();
    const io = getIo();
    if (io) io.to(`couple:${couple.id}`).emit('session:invite-declined', { id: session.id });
    res.json({ ok: true });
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
    const mechanic = session.GameType.mechanic;
    const pending = session.status === 'pending';
    res.json({
      session,
      events: presentSessionEvents(events, { mechanic, viewerId: req.user.id }),
      mechanic,
      mode: session.mode,
      waiting_for_partner: pending,
      is_host: String(session.host_user_id) === String(req.user.id),
      game_name: session.GameType?.name || '',
    });
  })
);

sessions.post(
  '/:id/next',
  asyncHandler(async (req, res) => {
    const { session, couple } = await loadSession(req.params.id, req.user.id);
    if (session.status === 'pending') {
      return res.status(403).json({ error: 'live_waiting', code: 'live_waiting' });
    }
    if (couple.status === 'paused' || session.status === 'paused') {
      return res.status(403).json({ error: 'paused', code: 'paused' });
    }
    if (session.status === 'completed') {
      return res.json({ done: true, item: null });
    }
    const mechanic = getMechanic(session.GameType.mechanic);
    const variant = req.body?.variant === 'truth' || req.body?.variant === 'dare' ? req.body.variant : null;
    const result = await mechanic.serve({ session, user: req.user, couple, variant });
    const io = getIo();
    if (io && !result.reused) {
      io.to(`couple:${couple.id}`).emit('session:next', {
        sessionId: session.id,
        result,
        mechanic: session.GameType?.mechanic,
        game_name: session.GameType?.name,
        slug: session.GameType?.slug,
        plays_in_chat: playsInChat(session.GameType?.mechanic),
      });
    }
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
    if (session.status === 'pending') {
      return res.status(403).json({ error: 'live_waiting', code: 'live_waiting' });
    }
    if (type !== 'skipped' && (couple.status === 'paused' || session.status === 'paused')) {
      return res.status(403).json({ error: 'paused', code: 'paused' });
    }
    const event = await GameSessionEvent.create({
      session_id: session.id,
      content_item_id: req.body.content_item_id || null,
      acted_by: req.user.id,
      event_type: type,
      response_body: req.body.response_body || null,
    });
    const mechanic = getMechanic(session.GameType.mechanic);
    const extra = await mechanic.onEvent(
      { session, user: req.user, couple },
      event,
      req.body.response_body
    );
    const io = getIo();
    if (io) {
      io.to(`couple:${couple.id}`).emit('session:event', {
        sessionId: session.id,
        event_type: type,
        skipped: type === 'skipped',
        extra,
        content_item_id: req.body.content_item_id || null,
      });
    }
    res.json({ event, extra });
  })
);

sessions.post(
  '/:id/complete',
  asyncHandler(async (req, res) => {
    const { session, couple } = await loadSession(req.params.id, req.user.id);
    if (session.status === 'pending') {
      session.status = 'abandoned';
      session.ended_at = new Date();
      await session.save();
      const io = getIo();
      if (io) io.to(`couple:${couple.id}`).emit('session:invite-declined', { id: session.id });
      return res.json({ session, cancelled: true });
    }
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
