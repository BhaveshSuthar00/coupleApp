const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Couple = sequelize.define(
  'Couple',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    invite_code: { type: DataTypes.STRING(20), allowNull: false, unique: true },
    invite_code_expires_at: { type: DataTypes.DATE, allowNull: true },
    status: {
      type: DataTypes.ENUM('pending', 'active', 'paused', 'unlinked'),
      allowNull: false,
      defaultValue: 'pending',
    },
    current_tier_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    streak_days: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
    last_active_at: { type: DataTypes.DATE, allowNull: true },
    bond_type: { type: DataTypes.ENUM('dating', 'engaged', 'married'), allowNull: true },
    together_since: { type: DataTypes.DATEONLY, allowNull: true },
    unlink_requested_by: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    unlink_requested_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: 'couples' }
);

module.exports = Couple;
