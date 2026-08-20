const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Tier = sequelize.define(
  'Tier',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    slug: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    label: { type: DataTypes.STRING(100), allowNull: false },
    level: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, unique: true },
    requires_subscription: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  { tableName: 'tiers', timestamps: false }
);

module.exports = Tier;
