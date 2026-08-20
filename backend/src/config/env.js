const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const crypto = require('crypto');

function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing env ${name}`);
  }
  return value;
}

const masterKeyB64 = process.env.MASTER_KEY_B64;
let masterKey;
if (masterKeyB64) {
  masterKey = Buffer.from(masterKeyB64, 'base64');
} else {
  masterKey = crypto.createHash('sha256').update('dev-only-local-master-key').digest();
}

module.exports = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    name: process.env.DB_NAME || 'couples',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'password',
  },
  jwtAccessSecret: required('JWT_ACCESS_SECRET', 'dev-access-secret-change-me-32chars!!'),
  jwtAccessTtl: process.env.JWT_ACCESS_TTL || '15m',
  refreshTtlDays: Number(process.env.REFRESH_TTL_DAYS || 30),
  masterKey,
  dekVersion: Number(process.env.DEK_VERSION || 1),
  consentRenewalDays: Number(process.env.CONSENT_RENEWAL_DAYS || 75),
  unlinkCooldownHours: Number(process.env.UNLINK_COOLDOWN_HOURS || 48),
  internalBasicUser: process.env.INTERNAL_BASIC_USER || 'ops',
  internalBasicPassword: process.env.INTERNAL_BASIC_PASSWORD || 'change-me-internal',
  smtpFrom: process.env.SMTP_FROM || 'noreply@localhost',
  appBaseUrl: process.env.APP_BASE_URL || 'http://localhost:5173',
  ccbill: {
    account: process.env.CCBILL_ACCOUNT || '',
    flexformId: process.env.CCBILL_FLEXFORM_ID || '',
    webhookSecret: process.env.CCBILL_WEBHOOK_SECRET || 'change-me-ccbill',
    checkoutBase: process.env.CCBILL_CHECKOUT_BASE || 'https://api.ccbill.com/wap-frontflex/flexforms',
  },
};
