const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CoupleTierUnlock = sequelize.define(
  'CoupleTierUnlock',
  {
    couple_id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    tier_id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    unlocked_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    unlocked_via: {
      type: DataTypes.ENUM('mutual_progression', 'subscription', 'promo'),
      allowNull: false,
      defaultValue: 'mutual_progression',
    },
  },
  { tableName: 'couple_tier_unlocks', timestamps: false }
);

module.exports = CoupleTierUnlock;
