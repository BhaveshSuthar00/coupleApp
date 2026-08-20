const crypto = require('crypto');
const env = require('../../config/env');

class LocalKmsProvider {
  constructor(masterKey) {
    this.masterKey = masterKey;
  }

  wrap(dek) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.masterKey, iv);
    const wrapped = Buffer.concat([cipher.update(dek), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([iv, tag, wrapped]).toString('base64');
  }

  unwrap(wrappedB64) {
    const buf = Buffer.from(wrappedB64, 'base64');
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const wrapped = buf.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.masterKey, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(wrapped), decipher.final()]);
  }
}

function createKms() {
  return new LocalKmsProvider(env.masterKey);
}

module.exports = { LocalKmsProvider, createKms };
