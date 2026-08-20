const { Op } = require('sequelize');

async function pickEligibleContent({ coupleId, gameTypeId, excludeIds = [] }) {
  const {
    ContentItem,
    ContentItemCategory,
    CoupleBoundaryResolution,
    CoupleTierUnlock,
    Tier,
    Couple,
    BoundaryCategory,
  } = require('../models');

  const couple = await Couple.findByPk(coupleId);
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
      tier_id: { [Op.in]: allowedTierIds.length ? allowedTierIds : [0] },
      ...(excludeIds.length ? { id: { [Op.notIn]: excludeIds } } : {}),
    },
    include: [{ model: BoundaryCategory, through: { attributes: [] } }, Tier],
  });

  const eligible = [];
  for (const item of items) {
    const cats = item.BoundaryCategories || [];
    const statuses = cats.map((c) => resByCat.get(String(c.id)) || 'blocked');
    if (statuses.includes('blocked')) continue;
    const isCustom = customTier && String(item.tier_id) === String(customTier.id);
    if (isCustom && (statuses.length === 0 || statuses.some((s) => s !== 'allowed'))) continue;
    if (item.Tier && item.Tier.level > maxLevel) continue;
    const soft = statuses.includes('soft');
    eligible.push({ item, soft });
  }

  if (!eligible.length) return null;
  return eligible[Math.floor(Math.random() * eligible.length)];
}

module.exports = { pickEligibleContent };
