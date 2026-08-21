const { Op } = require('sequelize');
const { hasActiveSubscription } = require('./couples');

async function listEligibleContent({ coupleId, gameTypeId, excludeIds = [], kind = null }) {
  const {
    ContentItem,
    CoupleBoundaryResolution,
    CoupleTierUnlock,
    Tier,
    BoundaryCategory,
  } = require('../models');

  const unlocks = await CoupleTierUnlock.findAll({
    where: { couple_id: coupleId },
    include: [Tier],
  });
  const maxLevel = unlocks.reduce((m, u) => Math.max(m, u.Tier ? u.Tier.level : 0), 0);
  const allowedTierIds = unlocks.map((u) => u.tier_id);
  const customTier = await Tier.findOne({ where: { slug: 'custom' } });

  const resolutions = await CoupleBoundaryResolution.findAll({ where: { couple_id: coupleId } });
  const resByCat = new Map(resolutions.map((r) => [String(r.category_id), r.resolved_status]));

  const items = await ContentItem.findAll({
    where: {
      game_type_id: gameTypeId,
      is_active: true,
      moderation_status: 'approved',
      ...(excludeIds.length ? { id: { [Op.notIn]: excludeIds } } : {}),
    },
    include: [{ model: BoundaryCategory, through: { attributes: [] } }, Tier],
  });

  const eligible = [];
  let paidItemsLocked = 0;
  for (const item of items) {
    const needsSub = item.Tier?.requires_subscription;
    const unlocked = allowedTierIds.some((id) => String(id) === String(item.tier_id));
    if (item.Tier && item.Tier.level > maxLevel) {
      if (needsSub) paidItemsLocked += 1;
      continue;
    }
    if (!unlocked) {
      if (needsSub) paidItemsLocked += 1;
      continue;
    }
    const cats = item.BoundaryCategories || [];
    const statuses = cats.map((c) => resByCat.get(String(c.id)) || 'blocked');
    if (statuses.includes('blocked')) continue;
    const itemKind = promptKind(item.body);
    if (kind === 'truth' && itemKind !== 'truth') continue;
    if (kind === 'dare' && itemKind !== 'dare') continue;
    const isCustom = customTier && String(item.tier_id) === String(customTier.id);
    if (isCustom && (statuses.length === 0 || statuses.some((s) => s !== 'allowed'))) continue;
    const soft = statuses.includes('soft');
    eligible.push({ item, soft });
  }

  return { eligible, paidItemsLocked, totalItems: items.length };
}

function promptKind(body) {
  const text = String(body || '').trim();
  if (/^truth\b/i.test(text)) return 'truth';
  if (/^dare\b/i.test(text)) return 'dare';
  return null;
}

async function pickEligibleContent({ coupleId, gameTypeId, excludeIds = [], kind = null }) {
  const { eligible } = await listEligibleContent({ coupleId, gameTypeId, excludeIds, kind });
  if (!eligible.length) return null;
  return eligible[Math.floor(Math.random() * eligible.length)];
}

async function describeGameAvailability(coupleId, gameTypeId) {
  const { eligible, paidItemsLocked, totalItems } = await listEligibleContent({
    coupleId,
    gameTypeId,
  });
  const subscribed = await hasActiveSubscription(coupleId);
  const playable = eligible.length > 0;
  let lock_reason = null;
  if (!playable) {
    if (paidItemsLocked > 0 && !subscribed) lock_reason = 'paid_required';
    else if (totalItems > 0) lock_reason = 'no_eligible_content';
    else lock_reason = 'no_eligible_content';
  }
  return {
    eligible_count: eligible.length,
    playable,
    lock_reason,
    requires_subscription: lock_reason === 'paid_required',
  };
}

module.exports = { pickEligibleContent, listEligibleContent, describeGameAvailability };
