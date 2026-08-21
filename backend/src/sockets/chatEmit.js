const { Op } = require('sequelize');
const { sequelize, CoupleMember, ChatMessage } = require('../models');
const { ensureThread } = require('../services/couples');
const { getIo } = require('./io');

function socketsForUser(io, userId) {
  const out = [];
  for (const sock of io.sockets.sockets.values()) {
    if (String(sock.user?.id) === String(userId)) out.push(sock);
  }
  return out;
}

function isViewingChat(io, userId) {
  return socketsForUser(io, userId).some((sock) => sock.data?.chatOpen);
}

function setChatOpen(socket, open) {
  socket.data = socket.data || {};
  socket.data.chatOpen = Boolean(open);
}

async function markIncomingRead(coupleId, readerId) {
  const io = getIo();
  const thread = await ensureThread(coupleId);
  const [unread] = await sequelize.query(
    'SELECT id FROM chat_messages WHERE thread_id = ? AND sender_id <> ? AND read_at IS NULL',
    { replacements: [thread.id, readerId] }
  );
  if (!unread.length) return [];
  const now = new Date();
  const ids = unread.map((row) => row.id);
  await ChatMessage.update({ read_at: now }, { where: { id: { [Op.in]: ids } } });
  if (io) io.to(`couple:${coupleId}`).emit('chat:read', { ids, read_at: now });
  return ids;
}

async function emitChatMessage(coupleId, senderId, payload) {
  const io = getIo();
  if (!io) return;
  io.to(`couple:${coupleId}`).emit('chat:message', payload);
  const members = await CoupleMember.findAll({ where: { couple_id: coupleId } });
  for (const member of members) {
    if (String(member.user_id) === String(senderId)) continue;
    if (isViewingChat(io, member.user_id)) {
      await markIncomingRead(coupleId, member.user_id);
      continue;
    }
    if (!socketsForUser(io, member.user_id).length) continue;
    io.to(`user:${member.user_id}`).emit('chat:notify', {
      id: payload.id,
      body: String(payload.body || '').slice(0, 80),
      sender_id: payload.sender_id,
    });
  }
}

module.exports = { emitChatMessage, setChatOpen, isViewingChat, socketsForUser, markIncomingRead };
