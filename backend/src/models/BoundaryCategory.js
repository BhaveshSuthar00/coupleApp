const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const BoundaryCategory = sequelize.define(
  'BoundaryCategory',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    slug: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    label: { type: DataTypes.STRING(150), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    min_tier_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  },
  { tableName: 'boundary_categories', updatedAt: false }
);

module.exports = BoundaryCategory;
