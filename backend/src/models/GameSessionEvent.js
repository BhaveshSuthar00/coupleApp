const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const { encryptEnvelope, decryptEnvelope } = require('../services/crypto');

const GameSessionEvent = sequelize.define(
  'GameSessionEvent',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    session_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    content_item_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    acted_by: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    event_type: {
      type: DataTypes.ENUM('served', 'responded', 'skipped', 'completed', 'reacted'),
      allowNull: false,
    },
    response_body: { type: DataTypes.TEXT, allowNull: true },
  },
  { tableName: 'game_session_events', updatedAt: false }
);

GameSessionEvent.beforeCreate((row) => {
  if (row.response_body && !String(row.response_body).startsWith('v')) {
    row.response_body = encryptEnvelope(row.response_body);
  }
});

function decryptResponse(row) {
  if (row && row.response_body) {
    try {
      row.response_body = decryptEnvelope(row.response_body);
    } catch {
      /* leave ciphertext */
    }
  }
}

GameSessionEvent.afterCreate(decryptResponse);
GameSessionEvent.afterFind((found) => {
  const rows = Array.isArray(found) ? found : found ? [found] : [];
  rows.forEach(decryptResponse);
});

module.exports = GameSessionEvent;
