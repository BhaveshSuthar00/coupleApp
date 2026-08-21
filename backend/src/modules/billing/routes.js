const express = require('express');
const { Couple, CoupleSubscription, Tier } = require('../../models');
const { requireAuth } = require('../../middleware/auth');
const { asyncHandler } = require('../../middleware/error');
const {
  requireCoupleMember,
  applySubscriptionState,
  statusFromBillingEvent,
} = require('../../services/couples');
const env = require('../../config/env');

const router = express.Router();

function ccbillConfigured() {
  return Boolean(env.ccbill.account && env.ccbill.flexformId);
}

async function activateLocalHeat(coupleId, planSlug) {
  const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  return applySubscriptionState({
    coupleId,
    planSlug: planSlug || 'heat_monthly',
    status: 'trialing',
    provider: 'local_sim',
    providerRef: `sim-${coupleId}`,
    periodEnd,
  });
}

router.post(
  '/checkout',
  requireAuth,
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id);
    const plan = req.body.plan_slug || 'heat_monthly';
    if (!ccbillConfigured()) {
      if (env.nodeEnv === 'production') {
        return res.status(503).json({ error: 'billing_not_configured', code: 'billing_not_configured' });
      }
      const sub = await activateLocalHeat(couple.id, plan);
      return res.json({
        simulated: true,
        url: null,
        provider: 'local_sim',
        plan_slug: plan,
        subscription: sub,
      });
    }
    const flex = env.ccbill.flexformId;
    const ref = `c${couple.id}-${Date.now()}`;
    const url = `${env.ccbill.checkoutBase}/${flex}?clientAccnum=${encodeURIComponent(
      env.ccbill.account
    )}&couple_id=${couple.id}&plan=${encodeURIComponent(plan)}&ref=${ref}`;
    res.json({ url, provider: 'ccbill', plan_slug: plan, provider_ref: ref, simulated: false });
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
    const expected = env.ccbill.webhookSecret;
    if (!expected || expected === env.INSECURE_DEFAULTS.webhookSecret) {
      if (env.nodeEnv === 'production') {
        return res.status(503).json({ error: 'webhook_not_configured' });
      }
    }
    if (secret !== expected) {
      return res.status(401).json({ error: 'unauthorized' });
    }
    const coupleId = Number(req.body.couple_id);
    if (!Number.isFinite(coupleId) || coupleId < 1) {
      return res.status(400).json({ error: 'invalid_couple' });
    }
    const couple = await Couple.findByPk(coupleId);
    if (!couple) return res.status(404).json({ error: 'not_found' });
    const event = req.body.event || 'NewSaleSuccess';
    const provider_ref = req.body.subscriptionId || req.body.ref || `ccbill-${coupleId}`;
    const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const status = statusFromBillingEvent(event);
    await applySubscriptionState({
      coupleId,
      planSlug: req.body.plan_slug || 'heat_monthly',
      status,
      provider: 'ccbill',
      providerRef: provider_ref,
      periodEnd,
    });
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
