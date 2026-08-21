const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const { encryptEnvelope, decryptEnvelope } = require('../services/crypto');

const User = sequelize.define(
  'User',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
    password_hash: { type: DataTypes.STRING(255), allowNull: false },
    display_name: { type: DataTypes.STRING(100), allowNull: false },
    avatar_key: { type: DataTypes.STRING(40), allowNull: true },
    date_of_birth: { type: DataTypes.DATEONLY, allowNull: false },
    age_verified_at: { type: DataTypes.DATE, allowNull: true },
    age_verification_method: { type: DataTypes.STRING(50), allowNull: true },
    email_verified_at: { type: DataTypes.DATE, allowNull: true },
    totp_secret: { type: DataTypes.STRING(255), allowNull: true },
    totp_enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    status: { type: DataTypes.ENUM('active', 'suspended', 'deleted'), allowNull: false, defaultValue: 'active' },
    deleted_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: 'users', paranoid: true, deletedAt: 'deleted_at' }
);

User.beforeSave((user) => {
  if (user.changed('totp_secret') && user.totp_secret && !String(user.totp_secret).startsWith('v')) {
    user.totp_secret = encryptEnvelope(user.totp_secret);
  }
});

User.prototype.getTotpSecretPlain = function getTotpSecretPlain() {
  return this.totp_secret ? decryptEnvelope(this.totp_secret) : null;
};

module.exports = User;
