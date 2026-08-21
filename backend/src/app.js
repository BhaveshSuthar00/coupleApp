const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const { errorHandler } = require('./middleware/error');
const { requireInternalBasic } = require('./middleware/internalBasic');
const authRoutes = require('./modules/auth/routes');
const couplesRoutes = require('./modules/couples/routes');
const { boundariesRouter, safetyRouter, moodRouter } = require('./modules/boundaries/routes');
const { gameTypesRouter, sessionsRouter } = require('./modules/games/routes');
const chatRoutes = require('./modules/chat/routes');
const { billingRouter, tiersRouter } = require('./modules/billing/routes');
const trustRoutes = require('./modules/trust/routes');
const { CoupleTierUnlock } = require('./models');

const app = express();
app.set('trust proxy', 1);
app.use(
  helmet({
    hsts: env.nodeEnv === 'production' ? { maxAge: 15552000, includeSubDomains: true } : false,
  })
);
app.use(
  cors({
    origin: env.nodeEnv === 'production' ? env.frontendOrigin : true,
    credentials: false,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/auth', authRoutes);
app.use('/couples', couplesRoutes);
app.use('/boundaries', boundariesRouter);
app.use('/safety', safetyRouter);
app.use('/mood-checkins', moodRouter);
app.use('/game-types', gameTypesRouter);
app.use('/sessions', sessionsRouter);
app.use('/chat', chatRoutes);
app.use('/billing', billingRouter);
app.use('/tiers', tiersRouter);
app.use('/trust', trustRoutes);

app.get(
  '/couples/me/tiers',
  require('./middleware/auth').requireAuth,
  async (req, res, next) => {
    try {
      const { requireCoupleMember } = require('./services/couples');
      const couple = await requireCoupleMember(req.user.id);
      const unlocks = await CoupleTierUnlock.findAll({ where: { couple_id: couple.id } });
      res.json({ current_tier_id: couple.current_tier_id, unlocks });
    } catch (e) {
      next(e);
    }
  }
);

app.get('/internal/health', requireInternalBasic, (req, res) => {
  res.json({ ok: true });
});

app.use(errorHandler);

module.exports = { app };
