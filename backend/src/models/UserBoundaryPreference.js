const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const UserBoundaryPreference = sequelize.define(
  'UserBoundaryPreference',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    couple_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    category_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    answer: { type: DataTypes.ENUM('yes', 'maybe', 'no'), allowNull: false },
  },
  { tableName: 'user_boundary_preferences', createdAt: false }
);

module.exports = UserBoundaryPreference;
