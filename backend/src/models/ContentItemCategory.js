const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ContentItemCategory = sequelize.define(
  'ContentItemCategory',
  {
    content_item_id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    category_id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
  },
  { tableName: 'content_item_categories', timestamps: false }
);

module.exports = ContentItemCategory;
