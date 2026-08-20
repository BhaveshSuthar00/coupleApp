const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const { createKms } = require('./kms');

const kms = createKms();
const storePath = path.resolve(__dirname, '../../.dek-store.json');

function loadStore() {
  if (!fs.existsSync(storePath)) {
    const dek = crypto.randomBytes(32);
    const store = {
      currentVersion: env.dekVersion,
      keys: { [String(env.dekVersion)]: kms.wrap(dek) },
    };
    fs.writeFileSync(storePath, JSON.stringify(store, null, 2));
    return store;
  }
  return JSON.parse(fs.readFileSync(storePath, 'utf8'));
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
  const dek = dekFor(row.dek_version);
  const iv = Buffer.from(row.body_iv).subarray(0, 12);
  const tag = Buffer.from(row.body_auth_tag);
  const decipher = crypto.createDecipheriv('aes-256-gcm', dek, iv);
  decipher.setAuthTag(tag.length > 16 ? tag.subarray(0, 16) : tag);
  return Buffer.concat([decipher.update(row.body_ciphertext), decipher.final()]).toString('utf8');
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
};
