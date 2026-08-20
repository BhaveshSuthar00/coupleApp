const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CoupleMember = sequelize.define(
  'CoupleMember',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    couple_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    accepted_at: { type: DataTypes.DATE, allowNull: true },
    role: { type: DataTypes.ENUM('member'), allowNull: false, defaultValue: 'member' },
    joined_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { tableName: 'couple_members', createdAt: 'joined_at', updatedAt: false }
);

module.exports = CoupleMember;
