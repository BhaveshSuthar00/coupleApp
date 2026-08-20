const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CoupleBoundaryResolution = sequelize.define(
  'CoupleBoundaryResolution',
  {
    couple_id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    category_id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    resolved_status: { type: DataTypes.ENUM('allowed', 'soft', 'blocked'), allowNull: false },
    recomputed_at: { type: DataTypes.DATE, allowNull: false },
  },
  { tableName: 'couple_boundary_resolutions', timestamps: false }
);

module.exports = CoupleBoundaryResolution;
