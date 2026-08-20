const express = require('express');
const crypto = require('crypto');
const { CoupleSubscription, Tier } = require('../../models');
const { requireAuth } = require('../../middleware/auth');
const { asyncHandler } = require('../../middleware/error');
const { requireCoupleMember, unlockPaidTiers } = require('../../services/couples');
const env = require('../../config/env');

const router = express.Router();

router.post(
  '/checkout',
  requireAuth,
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id);
    const plan = req.body.plan_slug || 'heat_monthly';
    const flex = env.ccbill.flexformId || 'demo-flexform';
    const ref = `c${couple.id}-${Date.now()}`;
    const url = `${env.ccbill.checkoutBase}/${flex}?clientAccnum=${encodeURIComponent(
      env.ccbill.account || '000000'
    )}&couple_id=${couple.id}&plan=${encodeURIComponent(plan)}&ref=${ref}`;
    res.json({ url, provider: 'ccbill', plan_slug: plan, provider_ref: ref });
  })
);

router.get(
  '/subscription',
  requireAuth,
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id);
    const sub = await CoupleSubscription.findOne({
      where: { couple_id: couple.id },
      order: [['id', 'DESC']],
    });
    res.json({ subscription: sub });
  })
);

router.post(
  '/webhooks/ccbill',
  express.urlencoded({ extended: true }),
  asyncHandler(async (req, res) => {
    const secret = req.headers['x-ccbill-secret'] || req.body.secret;
    if (secret !== env.ccbill.webhookSecret) {
      return res.status(401).json({ error: 'unauthorized' });
    }
    const coupleId = Number(req.body.couple_id);
    const event = req.body.event || 'NewSaleSuccess';
    const provider_ref = req.body.subscriptionId || req.body.ref || crypto.randomUUID();
    const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    let status = 'active';
    if (event === 'Cancellation') status = 'canceled';
    if (event === 'RenewalFailure' || event === 'Expiration') status = 'past_due';
    if (event === 'Trial') status = 'trialing';
    await CoupleSubscription.create({
      couple_id: coupleId,
      plan_slug: req.body.plan_slug || 'heat_monthly',
      status,
      current_period_end: periodEnd,
      provider: 'ccbill',
      provider_ref,
    });
    if (status === 'active' || status === 'trialing') {
      await unlockPaidTiers(coupleId, 'subscription');
    }
    res.json({ ok: true });
  })
);

const tiersRouter = express.Router();
tiersRouter.use(requireAuth);
tiersRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const tiers = await Tier.findAll({ where: { is_active: true }, order: [['level', 'ASC']] });
    res.json({ tiers });
  })
);

module.exports = { billingRouter: router, tiersRouter };
