const { Couple, CoupleMember, ChatThread, Tier, CoupleTierUnlock, CoupleSubscription } = require('../models');

async function getActiveCoupleForUser(userId) {
  const membership = await CoupleMember.findOne({
    where: { user_id: userId },
    include: [{ model: Couple, where: { status: ['pending', 'active', 'paused'] }, required: true }],
    order: [['id', 'DESC']],
  });
  if (!membership) return null;
  return membership.Couple;
}

async function requireCoupleMember(userId) {
  const couple = await getActiveCoupleForUser(userId);
  if (!couple) {
    const err = new Error('No couple');
    err.status = 400;
    err.code = 'no_couple';
    throw err;
  }
  return couple;
}

async function requirePairedCouple(userId) {
  const couple = await requireCoupleMember(userId);
  if (couple.status !== 'active' && couple.status !== 'paused') {
    const err = new Error('couple_not_active');
    err.status = 403;
    err.code = 'couple_not_active';
    throw err;
  }
  return couple;
}

async function bumpStreak(couple) {
  const now = new Date();
  const last = couple.last_active_at ? new Date(couple.last_active_at) : null;
  const today = now.toISOString().slice(0, 10);
  const lastDay = last ? last.toISOString().slice(0, 10) : null;
  if (lastDay === today) {
    couple.last_active_at = now;
    await couple.save();
    return;
  }
  const yest = new Date(now);
  yest.setUTCDate(yest.getUTCDate() - 1);
  const yestDay = yest.toISOString().slice(0, 10);
  couple.streak_days = lastDay === yestDay ? couple.streak_days + 1 : 1;
  couple.last_active_at = now;
  await couple.save();
}

function isPaidEntitlement(sub, now = new Date()) {
  if (!sub) return false;
  if (sub.status !== 'active' && sub.status !== 'trialing') return false;
  return new Date(sub.current_period_end) > new Date(now);
}

async function hasActiveSubscription(coupleId, now = new Date()) {
  const sub = await CoupleSubscription.findOne({
    where: { couple_id: coupleId },
    order: [['id', 'DESC']],
  });
  return isPaidEntitlement(sub, now);
}

function statusFromBillingEvent(event) {
  if (event === 'Cancellation') return 'canceled';
  if (event === 'RenewalFailure' || event === 'Expiration') return 'past_due';
  if (event === 'Trial') return 'trialing';
  return 'active';
}

async function applySubscriptionState({
  coupleId,
  planSlug,
  status,
  provider,
  providerRef,
  periodEnd,
}) {
  let sub = null;
  if (providerRef) {
    sub = await CoupleSubscription.findOne({
      where: { couple_id: coupleId, provider_ref: providerRef },
    });
  }
  if (!sub) {
    sub = await CoupleSubscription.findOne({
      where: { couple_id: coupleId },
      order: [['id', 'DESC']],
    });
  }
  const fields = {
    couple_id: coupleId,
    plan_slug: planSlug || sub?.plan_slug || 'heat_monthly',
    status,
    current_period_end: periodEnd,
    provider,
    provider_ref: providerRef || sub?.provider_ref || null,
  };
  if (sub) {
    sub.plan_slug = fields.plan_slug;
    sub.status = fields.status;
    sub.current_period_end = fields.current_period_end;
    sub.provider = fields.provider;
    sub.provider_ref = fields.provider_ref;
    await sub.save();
  } else {
    sub = await CoupleSubscription.create(fields);
  }
  if (isPaidEntitlement(sub)) {
    await unlockPaidTiers(coupleId, 'subscription');
  } else {
    await revokePaidTiers(coupleId);
  }
  return sub;
}

async function unlockFreeTiers(coupleId) {
  const spark = await Tier.findOne({ where: { slug: 'spark' } });
  const warm = await Tier.findOne({ where: { slug: 'warm' } });
  if (spark) {
    await CoupleTierUnlock.findOrCreate({
      where: { couple_id: coupleId, tier_id: spark.id },
      defaults: { unlocked_via: 'mutual_progression' },
    });
  }
  if (warm) {
    await CoupleTierUnlock.findOrCreate({
      where: { couple_id: coupleId, tier_id: warm.id },
      defaults: { unlocked_via: 'mutual_progression' },
    });
  }
  const couple = await Couple.findByPk(coupleId);
  if (warm && couple && !couple.current_tier_id) {
    couple.current_tier_id = warm.id;
    await couple.save();
  }
}

async function unlockPaidTiers(coupleId, via = 'subscription') {
  const paid = await Tier.findAll({ where: { requires_subscription: true } });
  for (const t of paid) {
    await CoupleTierUnlock.findOrCreate({
      where: { couple_id: coupleId, tier_id: t.id },
      defaults: { unlocked_via: via },
    });
  }
  const fire = await Tier.findOne({ where: { slug: 'fire' } });
  const couple = await Couple.findByPk(coupleId);
  if (fire && couple) {
    couple.current_tier_id = fire.id;
    await couple.save();
  }
}

async function revokePaidTiers(coupleId) {
  const paid = await Tier.findAll({ where: { requires_subscription: true } });
  const paidIds = paid.map((t) => t.id);
  if (paidIds.length) {
    await CoupleTierUnlock.destroy({ where: { couple_id: coupleId, tier_id: paidIds } });
  }
  const couple = await Couple.findByPk(coupleId);
  if (!couple) return;
  const remaining = await CoupleTierUnlock.findAll({
    where: { couple_id: coupleId },
    include: [Tier],
  });
  const best = remaining.reduce((acc, row) => {
    const level = row.Tier?.level || 0;
    if (!acc || level > (acc.Tier?.level || 0)) return row;
    return acc;
  }, null);
  couple.current_tier_id = best?.tier_id || null;
  await couple.save();
}

async function ensureThread(coupleId) {
  const [thread] = await ChatThread.findOrCreate({ where: { couple_id: coupleId } });
  return thread;
}

module.exports = {
  getActiveCoupleForUser,
  requireCoupleMember,
  requirePairedCouple,
  bumpStreak,
  isPaidEntitlement,
  hasActiveSubscription,
  statusFromBillingEvent,
  applySubscriptionState,
  unlockFreeTiers,
  unlockPaidTiers,
  revokePaidTiers,
  ensureThread,
};
