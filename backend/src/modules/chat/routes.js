const express = require('express');
const { ChatMessage, ChatThread, User } = require('../../models');
const { requireAuth } = require('../../middleware/auth');
const { messageLimiter } = require('../../middleware/rateLimits');
const { asyncHandler } = require('../../middleware/error');
const { requireCoupleMember, ensureThread, bumpStreak } = require('../../services/couples');
const { getIo } = require('../../sockets/io');

const router = express.Router();
router.use(requireAuth);

function present(msg) {
  return {
    id: msg.id,
    thread_id: msg.thread_id,
    sender_id: msg.sender_id,
    message_type: msg.message_type,
    body: msg.bodyPlaintext,
    game_session_event_id: msg.game_session_event_id,
    read_at: msg.read_at,
    created_at: msg.created_at,
  };
}

router.get(
  '/messages',
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id);
    const thread = await ensureThread(couple.id);
    const before = req.query.before;
    const where = { thread_id: thread.id };
    const { Op } = require('sequelize');
    if (before) where.id = { [Op.lt]: before };
    const messages = await ChatMessage.findAll({
      where,
      order: [['id', 'DESC']],
      limit: 50,
      include: [{ model: User, attributes: ['id', 'display_name'] }],
    });
    res.json({ thread_id: thread.id, messages: messages.reverse().map(present) });
  })
);

router.post(
  '/messages',
  messageLimiter,
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id);
    const thread = await ensureThread(couple.id);
    const msg = await ChatMessage.create({
      thread_id: thread.id,
      sender_id: req.user.id,
      message_type: 'text',
      bodyPlaintext: String(req.body.body || '').slice(0, 4000),
    });
    await bumpStreak(couple);
    const payload = present(msg);
    const io = getIo();
    if (io) io.to(`couple:${couple.id}`).emit('chat:message', payload);
    res.status(201).json({ message: payload });
  })
);

module.exports = router;
