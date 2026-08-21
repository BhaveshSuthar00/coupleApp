const { QueryTypes } = require('sequelize');
const { sequelize, ChatMessage } = require('../models');
const { decryptChatFields, encryptChatPlaintext } = require('./crypto');

console.log('[chat] service loaded (raw SQL insert)');

async function ensureReplyToColumn() {
  const [cols] = await sequelize.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'chat_messages' AND COLUMN_NAME = 'reply_to_id'`
  );
  if (cols.length) return;
  console.log('[chat] adding missing chat_messages.reply_to_id column');
  await sequelize.query(
    'ALTER TABLE chat_messages ADD COLUMN reply_to_id BIGINT UNSIGNED NULL AFTER game_session_event_id'
  );
  try {
    await sequelize.query(
      `ALTER TABLE chat_messages
       ADD CONSTRAINT fk_chat_messages_reply_to
       FOREIGN KEY (reply_to_id) REFERENCES chat_messages(id) ON DELETE SET NULL`
    );
  } catch (e) {
    console.warn('[chat] reply_to FK skipped', e.message);
  }
}

function toId(value) {
  if (value == null || value === '') return null;
  const n = typeof value === 'bigint' ? Number(value) : Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

function asId(value, name) {
  const n = toId(value);
  if (n == null) {
    const err = new Error(`invalid_${name}`);
    err.status = 400;
    err.code = 'send_failed';
    throw err;
  }
  return n;
}

function presentChatMessage(msg, replyTo = null) {
  let body = msg.bodyPlaintext ?? msg.body_plaintext;
  if (body == null) {
    try {
      body = decryptChatFields(msg);
    } catch (e) {
      console.error('[chat] present decrypt failed', e.message);
      body = '';
    }
  }
  const created = msg.createdAt ?? msg.created_at;
  const replyToId = toId(msg.reply_to_id ?? msg.replyToId);
  const user = msg.User || msg.user;
  return {
    id: toId(msg.id),
    thread_id: toId(msg.threadId ?? msg.thread_id),
    sender_id: toId(msg.senderId ?? msg.sender_id),
    sender_avatar: user?.avatar_key || msg.sender_avatar || null,
    sender_name: user?.display_name || msg.sender_name || null,
    message_type: msg.messageType ?? msg.message_type,
    body: body ?? '',
    game_session_event_id: toId(msg.gameSessionEventId ?? msg.game_session_event_id),
    reply_to_id: replyToId,
    reply_to: replyTo,
    read_at: msg.readAt ?? msg.read_at,
    created_at: created && created.toISOString ? created.toISOString() : created,
  };
}

function withReplyPreviews(presented) {
  const byId = new Map(presented.map((m) => [m.id, m]));
  return presented.map((m) => {
    if (!m.reply_to_id) return m;
    const parent = byId.get(m.reply_to_id);
    if (!parent) return m;
    return {
      ...m,
      reply_to: {
        id: parent.id,
        sender_id: parent.sender_id,
        body: String(parent.body || '').slice(0, 140),
      },
    };
  });
}

async function createChatMessage({
  threadId,
  senderId,
  body,
  messageType = 'text',
  gameSessionEventId = null,
  replyToId = null,
}) {
  const text = String(body || '').slice(0, 4000);
  if (!text.trim()) {
    const err = new Error('empty_message');
    err.status = 400;
    err.code = 'empty_message';
    throw err;
  }
  const enc = encryptChatPlaintext(text);
  const thread_id = asId(threadId, 'thread_id');
  const sender_id = asId(senderId, 'sender_id');
  const event_id = gameSessionEventId == null || gameSessionEventId === '' ? null : asId(gameSessionEventId, 'game_session_event_id');
  let reply_to_id = null;
  let replyTo = null;
  if (replyToId != null && replyToId !== '') {
    reply_to_id = asId(replyToId, 'reply_to_id');
    const parent = await ChatMessage.findByPk(reply_to_id);
    if (!parent || toId(parent.thread_id) !== thread_id) {
      const err = new Error('invalid_reply');
      err.status = 400;
      err.code = 'send_failed';
      throw err;
    }
    replyTo = {
      id: toId(parent.id),
      sender_id: toId(parent.sender_id),
      body: String(parent.body_plaintext || '').slice(0, 140),
    };
  }
  console.log('[chat] encrypt ok', {
    thread_id,
    sender_id,
    reply_to_id,
    bodyLen: text.length,
    ctLen: enc.body_ciphertext?.length,
    dek: enc.dek_version,
  });
  const result = await sequelize.query(
    `INSERT INTO chat_messages
      (thread_id, sender_id, message_type, body_ciphertext, body_iv, body_auth_tag, dek_version, game_session_event_id, reply_to_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
    {
      replacements: [
        thread_id,
        sender_id,
        messageType,
        enc.body_ciphertext,
        enc.body_iv,
        enc.body_auth_tag,
        Number(enc.dek_version),
        event_id,
        reply_to_id,
      ],
      type: QueryTypes.INSERT,
    }
  );
  const insertId = Array.isArray(result) ? result[0] : result;
  console.log('[chat] inserted', { insertId, reply_to_id });
  let msg = null;
  try {
    msg = await ChatMessage.findByPk(insertId);
  } catch (e) {
    console.error('[chat] reload after insert failed', e.message);
  }
  if (!msg) {
    msg = ChatMessage.build({
      id: insertId,
      thread_id,
      sender_id,
      message_type: messageType,
      game_session_event_id: event_id,
      reply_to_id,
    });
  }
  msg.setDataValue('body_plaintext', text);
  msg.setDataValue('reply_to_id', reply_to_id);
  try {
    const User = require('../models/User');
    const sender = await User.findByPk(sender_id, { attributes: ['id', 'display_name', 'avatar_key'] });
    if (sender) msg.User = sender;
  } catch (e) {
    console.warn('[chat] sender lookup skipped', e.message);
  }
  const presented = presentChatMessage(msg, replyTo);
  msg.presented = presented;
  return msg;
}

module.exports = { presentChatMessage, createChatMessage, withReplyPreviews, ensureReplyToColumn };
