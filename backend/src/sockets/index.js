const { verifyAccessToken } = require('../services/tokens');
const { User, CoupleMember } = require('../models');
const { ChatMessage } = require('../models');
const { requireCoupleMember, ensureThread, bumpStreak } = require('../services/couples');
const { setIo } = require('./io');

function present(msg) {
  return {
    id: msg.id,
    thread_id: msg.thread_id,
    sender_id: msg.sender_id,
    message_type: msg.message_type,
    body: msg.bodyPlaintext,
    created_at: msg.created_at,
    read_at: msg.read_at,
  };
}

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
    const memberships = await CoupleMember.findAll({ where: { user_id: socket.user.id } });
    for (const m of memberships) {
      socket.join(`couple:${m.couple_id}`);
    }

    socket.on('chat:send', async (data, cb) => {
      try {
        const couple = await requireCoupleMember(socket.user.id);
        const thread = await ensureThread(couple.id);
        const msg = await ChatMessage.create({
          thread_id: thread.id,
          sender_id: socket.user.id,
          message_type: 'text',
          bodyPlaintext: String(data?.body || '').slice(0, 4000),
        });
        await bumpStreak(couple);
        const payload = present(msg);
        io.to(`couple:${couple.id}`).emit('chat:message', payload);
        if (cb) cb({ ok: true, message: payload });
      } catch (e) {
        if (cb) cb({ ok: false, error: e.message });
      }
    });

    socket.on('chat:typing', async () => {
      const m = memberships[0];
      if (m) socket.to(`couple:${m.couple_id}`).emit('chat:typing', { user_id: socket.user.id });
    });

    socket.on('chat:read', async (data) => {
      if (!data?.id) return;
      const msg = await ChatMessage.findByPk(data.id);
      if (msg && String(msg.sender_id) !== String(socket.user.id)) {
        msg.read_at = new Date();
        await msg.save();
        const m = memberships[0];
        if (m) io.to(`couple:${m.couple_id}`).emit('chat:read', { id: msg.id, read_at: msg.read_at });
      }
    });
  });
}

module.exports = { attachSockets };
