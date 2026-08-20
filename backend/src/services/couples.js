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

async function hasActiveSubscription(coupleId) {
  const sub = await CoupleSubscription.findOne({
    where: { couple_id: coupleId, status: ['active', 'trialing'] },
    order: [['id', 'DESC']],
  });
  if (!sub) return false;
  return new Date(sub.current_period_end) > new Date();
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

async function ensureThread(coupleId) {
  const [thread] = await ChatThread.findOrCreate({ where: { couple_id: coupleId } });
  return thread;
}

module.exports = {
  getActiveCoupleForUser,
  requireCoupleMember,
  bumpStreak,
  hasActiveSubscription,
  unlockFreeTiers,
  unlockPaidTiers,
  ensureThread,
};
