const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ChatThread = sequelize.define(
  'ChatThread',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    couple_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, unique: true },
  },
  { tableName: 'chat_threads', updatedAt: false }
);

module.exports = ChatThread;
