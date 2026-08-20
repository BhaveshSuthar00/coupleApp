const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CoupleSubscription = sequelize.define(
  'CoupleSubscription',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    couple_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    plan_slug: { type: DataTypes.STRING(50), allowNull: false },
    status: {
      type: DataTypes.ENUM('active', 'canceled', 'past_due', 'trialing'),
      allowNull: false,
    },
    current_period_end: { type: DataTypes.DATE, allowNull: false },
    provider: { type: DataTypes.STRING(50), allowNull: false },
    provider_ref: { type: DataTypes.STRING(255), allowNull: true },
  },
  { tableName: 'couple_subscriptions', updatedAt: false }
);

module.exports = CoupleSubscription;
