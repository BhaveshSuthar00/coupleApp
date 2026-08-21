const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const GameSession = sequelize.define(
  'GameSession',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    couple_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    game_type_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    host_user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    mode: { type: DataTypes.ENUM('sync', 'async'), allowNull: false, defaultValue: 'async' },
    status: {
      type: DataTypes.ENUM('pending', 'active', 'paused', 'completed', 'abandoned'),
      allowNull: false,
      defaultValue: 'active',
    },
    started_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    ended_at: { type: DataTypes.DATE, allowNull: true },
    scheduled_for: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: 'game_sessions', createdAt: 'started_at', updatedAt: false }
);

module.exports = GameSession;
