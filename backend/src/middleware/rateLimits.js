const rateLimit = require('express-rate-limit');

function limiter({ windowMs, max }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    validate: false,
    keyGenerator: (req) => {
      const id = req.user?.id;
      return id ? `u:${id}` : `ip:${req.ip}`;
    },
  });
}

const loginLimiter = limiter({ windowMs: 15 * 60 * 1000, max: 20 });
const signupLimiter = limiter({ windowMs: 60 * 60 * 1000, max: 10 });
const refreshLimiter = limiter({ windowMs: 15 * 60 * 1000, max: 60 });
const redeemLimiter = limiter({ windowMs: 15 * 60 * 1000, max: 15 });
const messageLimiter = limiter({ windowMs: 60 * 1000, max: 40 });

module.exports = { loginLimiter, signupLimiter, refreshLimiter, redeemLimiter, messageLimiter };
