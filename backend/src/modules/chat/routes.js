const express = require('express');
const { User } = require('../../models');
const { requireAuth, requireVerifiedEmail } = require('../../middleware/auth');
const { messageLimiter } = require('../../middleware/rateLimits');
const { asyncHandler } = require('../../middleware/error');
const { requirePairedCouple, ensureThread, bumpStreak } = require('../../services/couples');
const { createChatMessage, presentChatMessage, withReplyPreviews } = require('../../services/chat');
const { emitChatMessage } = require('../../sockets/chatEmit');

const router = express.Router();
router.use(requireAuth, requireVerifiedEmail);

router.get(
  '/messages',
  asyncHandler(async (req, res) => {
    const couple = await requirePairedCouple(req.user.id);
    const thread = await ensureThread(couple.id);
    const { ChatMessage } = require('../../models');
    const before = req.query.before;
    const where = { thread_id: thread.id };
    const { Op } = require('sequelize');
    if (before) where.id = { [Op.lt]: before };
    const messages = await ChatMessage.findAll({
      where,
      order: [['id', 'ASC']],
      limit: 200,
      include: [{ model: User, attributes: ['id', 'display_name', 'avatar_key'] }],
    });
    res.json({ thread_id: thread.id, messages: withReplyPreviews(messages.map(presentChatMessage)) });
  })
);

router.post(
  '/messages',
  messageLimiter,
  asyncHandler(async (req, res) => {
    console.log('[chat] POST /messages', {
      userId: req.user?.id,
      bodyType: typeof req.body?.body,
      bodyLen: String(req.body?.body ?? '').length,
    });
    const couple = await requirePairedCouple(req.user.id);
    const thread = await ensureThread(couple.id);
    console.log('[chat] thread ready', { coupleId: couple.id, threadId: thread.id, status: couple.status });
    const msg = await createChatMessage({
      threadId: thread.id,
      senderId: req.user.id,
      body: req.body.body,
      replyToId: req.body.reply_to_id,
    });
    try {
      await bumpStreak(couple);
    } catch (e) {
      console.error('[chat] bumpStreak failed', e.message);
    }
    const payload = msg.presented || presentChatMessage(msg);
    console.log('[chat] POST ok', { id: payload.id, threadId: payload.thread_id });
    await emitChatMessage(couple.id, req.user.id, payload);
    res.status(201).json({ message: payload });
  })
);

module.exports = router;
