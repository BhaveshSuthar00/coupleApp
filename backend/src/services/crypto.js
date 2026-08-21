const crypto = require('crypto');
const fs = require('fs');
const env = require('../config/env');
const { createKms } = require('./kms');

const kms = createKms();
const storePath = env.dekStorePath;

function loadDekStore({
  filePath = storePath,
  nodeEnv = env.nodeEnv,
  dekVersion = env.dekVersion,
  fsApi = fs,
} = {}) {
  if (!fsApi.existsSync(filePath)) {
    if (nodeEnv === 'production') {
      throw new Error(
        `DEK store missing at ${filePath}. Restore the volume or set DEK_STORE_PATH; refusing to mint a new key.`
      );
    }
    const dek = crypto.randomBytes(32);
    const store = {
      currentVersion: dekVersion,
      keys: { [String(dekVersion)]: kms.wrap(dek) },
    };
    fsApi.writeFileSync(filePath, JSON.stringify(store, null, 2));
    return store;
  }
  return JSON.parse(fsApi.readFileSync(filePath, 'utf8'));
}

function loadStore() {
  return loadDekStore();
}

function dekFor(version) {
  const store = loadStore();
  const wrapped = store.keys[String(version)];
  if (!wrapped) {
    throw new Error(`Unknown DEK version ${version}`);
  }
  return kms.unwrap(wrapped);
}

function encryptBuffer(plaintext) {
  const version = env.dekVersion;
  const dek = dekFor(version);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', dek, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const iv16 = Buffer.concat([iv, Buffer.alloc(4)]);
  const tag16 = Buffer.concat([authTag, Buffer.alloc(0)]);
  return {
    body_ciphertext: ciphertext,
    body_iv: iv16.subarray(0, 16),
    body_auth_tag: Buffer.concat([authTag, Buffer.alloc(16 - authTag.length)]),
    dek_version: version,
    _gcm_iv: iv,
    _gcm_tag: authTag,
  };
}

function decryptChat({ body_ciphertext, body_iv, body_auth_tag, dek_version }) {
  const dek = dekFor(dek_version);
  const iv = Buffer.from(body_iv).subarray(0, 12);
  const tag = Buffer.from(body_auth_tag).subarray(0, 16);
  const actualTag = tag.subarray(0, 16);
  const decipher = crypto.createDecipheriv('aes-256-gcm', dek, iv);
  const trimmedTag = actualTag.length === 16 ? actualTag : actualTag;
  decipher.setAuthTag(trimmedTag.subarray(0, 16));
  try {
    return Buffer.concat([decipher.update(body_ciphertext), decipher.final()]).toString('utf8');
  } catch {
    const d2 = crypto.createDecipheriv('aes-256-gcm', dek, iv);
    d2.setAuthTag(Buffer.from(body_auth_tag).subarray(0, 16));
    return Buffer.concat([d2.update(body_ciphertext), d2.final()]).toString('utf8');
  }
}

function asBuffer(value) {
  if (value == null) return Buffer.alloc(0);
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (typeof value === 'string') {
    if (value.startsWith('\\x')) return Buffer.from(value.slice(2), 'hex');
    return Buffer.from(value, 'binary');
  }
  if (value.type === 'Buffer' && Array.isArray(value.data)) return Buffer.from(value.data);
  return Buffer.from(value);
}

function encryptChatPlaintext(text) {
  const version = env.dekVersion;
  const dek = dekFor(version);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', dek, iv);
  const ciphertext = Buffer.concat([cipher.update(String(text), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    body_ciphertext: ciphertext,
    body_iv: Buffer.concat([iv, Buffer.alloc(4, 0)]),
    body_auth_tag: authTag,
    dek_version: version,
  };
}

function decryptChatFields(row) {
  const dek = dekFor(row.dekVersion ?? row.dek_version);
  const iv = asBuffer(row.bodyIv ?? row.body_iv).subarray(0, 12);
  const tag = asBuffer(row.bodyAuthTag ?? row.body_auth_tag).subarray(0, 16);
  const ciphertext = asBuffer(row.bodyCiphertext ?? row.body_ciphertext);
  const decipher = crypto.createDecipheriv('aes-256-gcm', dek, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

function encryptEnvelope(plaintext) {
  const version = env.dekVersion;
  const dek = dekFor(version);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', dek, iv);
  const ct = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v${version}:${iv.toString('base64')}:${tag.toString('base64')}:${ct.toString('base64')}`;
}

function decryptEnvelope(value) {
  if (value == null || value === '') return value;
  if (!String(value).startsWith('v')) return value;
  const parts = String(value).split(':');
  if (parts.length !== 4) return value;
  const version = Number(parts[0].slice(1));
  const iv = Buffer.from(parts[1], 'base64');
  const tag = Buffer.from(parts[2], 'base64');
  const ct = Buffer.from(parts[3], 'base64');
  const dek = dekFor(version);
  const decipher = crypto.createDecipheriv('aes-256-gcm', dek, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

module.exports = {
  encryptChatPlaintext,
  decryptChatFields,
  encryptEnvelope,
  decryptEnvelope,
  encryptBuffer,
  decryptChat,
  loadDekStore,
};
