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
    reply_to_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    read_at: { type: DataTypes.DATE, allowNull: true },
    body_plaintext: { type: DataTypes.VIRTUAL },
  },
  { tableName: 'chat_messages', updatedAt: false, underscored: false }
);

ChatMessage.beforeValidate((row) => {
  const hasCipher =
    row.getDataValue('body_ciphertext') != null &&
    row.getDataValue('body_iv') != null &&
    row.getDataValue('body_auth_tag') != null &&
    row.getDataValue('dek_version') != null;
  console.log('[chat] beforeValidate', {
    hasCipher,
    keys: Object.keys(row.dataValues),
    ctLen: row.getDataValue('body_ciphertext')?.length,
    dek: row.getDataValue('dek_version'),
  });
  if (hasCipher) return;
  const plain = row.getDataValue('body_plaintext');
  if (plain == null || plain === '') return;
  const enc = encryptChatPlaintext(String(plain));
  row.setDataValue('body_ciphertext', enc.body_ciphertext);
  row.setDataValue('body_iv', enc.body_iv);
  row.setDataValue('body_auth_tag', enc.body_auth_tag);
  row.setDataValue('dek_version', enc.dek_version);
});

function decryptRow(row) {
  if (!row) return;
  try {
    row.setDataValue('body_plaintext', decryptChatFields(row));
  } catch {
    row.setDataValue('body_plaintext', null);
  }
}

ChatMessage.afterFind((found) => {
  const rows = Array.isArray(found) ? found : found ? [found] : [];
  rows.forEach(decryptRow);
});

module.exports = ChatMessage;
