const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const UserDevice = sequelize.define(
  'UserDevice',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    device_label: { type: DataTypes.STRING(150), allowNull: true },
    refresh_token_hash: { type: DataTypes.STRING(255), allowNull: false },
    last_seen_at: { type: DataTypes.DATE, allowNull: true },
    revoked_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: 'user_devices', updatedAt: false }
);

module.exports = UserDevice;
