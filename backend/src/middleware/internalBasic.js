const env = require('../config/env');

function requireInternalBasic(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Basic ')) {
    res.set('WWW-Authenticate', 'Basic');
    return res.status(401).json({ error: 'unauthorized' });
  }
  const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  const [user, pass] = decoded.split(':');
  if (user !== env.internalBasicUser || pass !== env.internalBasicPassword) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  next();
}

module.exports = { requireInternalBasic };
