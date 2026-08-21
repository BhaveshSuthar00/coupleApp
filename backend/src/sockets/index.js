const { verifyAccessToken } = require('../services/tokens');
const { User, CoupleMember, Couple } = require('../models');
const { requirePairedCouple, ensureThread, bumpStreak } = require('../services/couples');
const { createChatMessage, presentChatMessage } = require('../services/chat');
const { setIo } = require('./io');
const { emitChatMessage, setChatOpen, markIncomingRead } = require('./chatEmit');
const { clientError } = require('../middleware/error');

function attachSockets(io) {
  setIo(io);
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers.authorization || '').replace(/^Bearer\s+/i, '');
      if (!token) return next(new Error('unauthorized'));
      const payload = verifyAccessToken(token);
      const user = await User.findByPk(payload.sub);
      if (!user || user.status !== 'active') return next(new Error('unauthorized'));
      socket.user = user;
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', async (socket) => {
    const memberships = await CoupleMember.findAll({
      where: { user_id: socket.user.id },
      include: [Couple],
    });
    socket.join(`user:${socket.user.id}`);
    setChatOpen(socket, false);
    for (const m of memberships) {
      if (m.Couple && m.Couple.status !== 'unlinked') {
        socket.join(`couple:${m.couple_id}`);
      }
    }

    socket.on('chat:send', async (data, cb) => {
      try {
        if (!socket.user.email_verified_at) {
          if (cb) cb({ ok: false, error: 'email_unverified' });
          return;
        }
        console.log('[chat] socket send', { userId: socket.user.id, bodyLen: String(data?.body ?? '').length });
        const couple = await requirePairedCouple(socket.user.id);
        const thread = await ensureThread(couple.id);
        const msg = await createChatMessage({
          threadId: thread.id,
          senderId: socket.user.id,
          body: data?.body,
          replyToId: data?.reply_to_id,
        });
        try {
          await bumpStreak(couple);
        } catch (e) {
          console.error('[chat] bumpStreak failed', e.message);
        }
        const payload = msg.presented || presentChatMessage(msg);
        await emitChatMessage(couple.id, socket.user.id, payload);
        if (cb) cb({ ok: true, message: payload });
      } catch (e) {
        if (cb) cb({ ok: false, error: clientError(e).error });
      }
    });

    socket.on('chat:open', async () => {
      setChatOpen(socket, true);
      const m = memberships.find((row) => row.Couple && row.Couple.status !== 'unlinked');
      if (m) {
        try {
          await markIncomingRead(m.couple_id, socket.user.id);
        } catch (e) {
          console.error('[chat] markIncomingRead failed', e.message);
        }
      }
    });
    socket.on('chat:close', () => setChatOpen(socket, false));

    socket.on('chat:typing', async () => {
      const m = memberships.find((row) => row.Couple && row.Couple.status !== 'unlinked');
      if (m) socket.to(`couple:${m.couple_id}`).emit('chat:typing', { user_id: socket.user.id });
    });

    socket.on('chat:read', async () => {
      if (!socket.data?.chatOpen) return;
      const m = memberships.find((row) => row.Couple && row.Couple.status !== 'unlinked');
      if (m) {
        try {
          await markIncomingRead(m.couple_id, socket.user.id);
        } catch (e) {
          console.error('[chat] markIncomingRead failed', e.message);
        }
      }
    });
  });
}

module.exports = { attachSockets };
