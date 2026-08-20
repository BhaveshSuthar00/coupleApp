const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ContentItem = sequelize.define(
  'ContentItem',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    game_type_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    tier_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    body: { type: DataTypes.TEXT, allowNull: false },
    body_meta: { type: DataTypes.JSON, allowNull: true },
    locale: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'en' },
    is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    created_by: {
      type: DataTypes.ENUM('system', 'moderator', 'user_submitted'),
      allowNull: false,
      defaultValue: 'system',
    },
    moderation_status: {
      type: DataTypes.ENUM('approved', 'pending', 'rejected'),
      allowNull: false,
      defaultValue: 'approved',
    },
  },
  { tableName: 'content_items', updatedAt: false }
);

module.exports = ContentItem;
