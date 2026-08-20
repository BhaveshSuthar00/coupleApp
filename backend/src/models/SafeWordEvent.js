const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const SafeWordEvent = sequelize.define(
  'SafeWordEvent',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    couple_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    triggered_by: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    session_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    triggered_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    resumed_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: 'safe_word_events', timestamps: false }
);

module.exports = SafeWordEvent;
