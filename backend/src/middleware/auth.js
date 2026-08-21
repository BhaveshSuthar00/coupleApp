const { User } = require('../models');
const { verifyAccessToken } = require('../services/tokens');

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
      return res.status(401).json({ error: 'unauthorized' });
    }
    const payload = verifyAccessToken(token);
    const user = await User.findByPk(payload.sub);
    if (!user || user.status !== 'active') {
      return res.status(401).json({ error: 'unauthorized' });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'unauthorized' });
  }
}

function requireVerifiedEmail(req, res, next) {
  if (!req.user?.email_verified_at) {
    return res.status(403).json({ ok: false, error: 'email_unverified', code: 'email_unverified' });
  }
  next();
}

function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next();
  requireAuth(req, res, next);
}

module.exports = { requireAuth, optionalAuth, requireVerifiedEmail };
