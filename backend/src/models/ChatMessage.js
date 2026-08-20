const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const { encryptChatPlaintext, decryptChatFields } = require('../services/crypto');

const ChatMessage = sequelize.define(
  'ChatMessage',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    thread_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    sender_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    message_type: {
      type: DataTypes.ENUM('text', 'game_prompt', 'system'),
      allowNull: false,
      defaultValue: 'text',
    },
    body_ciphertext: { type: DataTypes.BLOB, allowNull: false },
    body_iv: { type: DataTypes.BLOB, allowNull: false },
    body_auth_tag: { type: DataTypes.BLOB, allowNull: false },
    dek_version: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false },
    game_session_event_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    read_at: { type: DataTypes.DATE, allowNull: true },
    bodyPlaintext: { type: DataTypes.VIRTUAL },
  },
  { tableName: 'chat_messages', updatedAt: false }
);

ChatMessage.beforeCreate((row) => {
  if (row.bodyPlaintext != null) {
    const enc = encryptChatPlaintext(row.bodyPlaintext);
    row.body_ciphertext = enc.body_ciphertext;
    row.body_iv = enc.body_iv;
    row.body_auth_tag = enc.body_auth_tag;
    row.dek_version = enc.dek_version;
  }
});

function decryptRow(row) {
  if (!row) return;
  try {
    row.bodyPlaintext = decryptChatFields(row);
  } catch {
    row.bodyPlaintext = null;
  }
}

ChatMessage.afterFind((found) => {
  const rows = Array.isArray(found) ? found : found ? [found] : [];
  rows.forEach(decryptRow);
});

ChatMessage.afterCreate(decryptRow);

module.exports = ChatMessage;
