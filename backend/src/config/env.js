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

const INSECURE_DEFAULTS = {
  jwtAccessSecret: 'dev-access-secret-change-me-32chars!!',
  internalBasicPassword: 'change-me-internal',
  webhookSecret: 'change-me-ccbill',
};

function assertProductionSecrets(opts = {}) {
  const nodeEnv = opts.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  if (nodeEnv !== 'production') return;
  const jwt = opts.jwtAccessSecret ?? process.env.JWT_ACCESS_SECRET;
  const master = opts.masterKeyB64 ?? process.env.MASTER_KEY_B64;
  const internal = opts.internalBasicPassword ?? process.env.INTERNAL_BASIC_PASSWORD;
  const webhook = opts.webhookSecret ?? process.env.CCBILL_WEBHOOK_SECRET;
  const missing = [];
  if (!jwt || jwt === INSECURE_DEFAULTS.jwtAccessSecret) missing.push('JWT_ACCESS_SECRET');
  if (!master) missing.push('MASTER_KEY_B64');
  if (!internal || internal === INSECURE_DEFAULTS.internalBasicPassword) {
    missing.push('INTERNAL_BASIC_PASSWORD');
  }
  if (!webhook || webhook === INSECURE_DEFAULTS.webhookSecret) missing.push('CCBILL_WEBHOOK_SECRET');
  if (missing.length) {
    throw new Error(`Refusing to start in production with insecure defaults: ${missing.join(', ')}`);
  }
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
  jwtAccessSecret: required('JWT_ACCESS_SECRET', INSECURE_DEFAULTS.jwtAccessSecret),
  jwtAccessTtl: process.env.JWT_ACCESS_TTL || '15m',
  refreshTtlDays: Number(process.env.REFRESH_TTL_DAYS || 30),
  masterKey,
  dekVersion: Number(process.env.DEK_VERSION || 1),
  dekStorePath: process.env.DEK_STORE_PATH || path.resolve(__dirname, '../../.dek-store.json'),
  consentRenewalDays: Number(process.env.CONSENT_RENEWAL_DAYS || 75),
  unlinkCooldownHours: Number(process.env.UNLINK_COOLDOWN_HOURS || 48),
  internalBasicUser: process.env.INTERNAL_BASIC_USER || 'ops',
  internalBasicPassword: process.env.INTERNAL_BASIC_PASSWORD || INSECURE_DEFAULTS.internalBasicPassword,
  smtpFrom: process.env.SMTP_FROM || 'noreply@localhost',
  appBaseUrl: process.env.APP_BASE_URL || 'http://localhost:5173',
  ccbill: {
    account: process.env.CCBILL_ACCOUNT || '',
    flexformId: process.env.CCBILL_FLEXFORM_ID || '',
    webhookSecret: process.env.CCBILL_WEBHOOK_SECRET || INSECURE_DEFAULTS.webhookSecret,
    checkoutBase: process.env.CCBILL_CHECKOUT_BASE || 'https://api.ccbill.com/wap-frontflex/flexforms',
  },
  assertProductionSecrets,
  INSECURE_DEFAULTS,
};
