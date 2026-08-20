const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const GameType = sequelize.define(
  'GameType',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    slug: { type: DataTypes.STRING(60), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(120), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    mechanic: {
      type: DataTypes.ENUM(
        'prompt_response',
        'blind_reveal',
        'swipe_tally',
        'scenario_chat',
        'scored_quiz'
      ),
      allowNull: false,
    },
    supports_async: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    supports_sync: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    config: { type: DataTypes.JSON, allowNull: true },
    is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  { tableName: 'game_types', updatedAt: false }
);

module.exports = GameType;
