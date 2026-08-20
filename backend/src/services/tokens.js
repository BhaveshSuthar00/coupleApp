const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');

function signAccessToken(user) {
  return jwt.sign({ sub: String(user.id), email: user.email }, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessTtl,
  });
}

function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtAccessSecret);
}

function generateRefreshToken() {
  return crypto.randomBytes(48).toString('base64url');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function accessExpiresInSeconds() {
  const ttl = env.jwtAccessTtl;
  if (ttl.endsWith('m')) return Number(ttl.slice(0, -1)) * 60;
  if (ttl.endsWith('s')) return Number(ttl.slice(0, -1));
  if (ttl.endsWith('h')) return Number(ttl.slice(0, -1)) * 3600;
  return 900;
}

function emailVerifyToken(userId) {
  return jwt.sign({ sub: String(userId), purpose: 'email' }, env.jwtAccessSecret, { expiresIn: '2d' });
}

function verifyEmailToken(token) {
  const payload = jwt.verify(token, env.jwtAccessSecret);
  if (payload.purpose !== 'email') throw new Error('invalid');
  return payload;
}

module.exports = {
  signAccessToken,
  verifyAccessToken,
  generateRefreshToken,
  hashToken,
  accessExpiresInSeconds,
  emailVerifyToken,
  verifyEmailToken,
};
