const { Op } = require('sequelize');

function resolveStatus(answers) {
  if (answers.length < 2) return 'blocked';
  if (answers.includes('no')) return 'blocked';
  if (answers.every((a) => a === 'yes')) return 'allowed';
  return 'soft';
}

async function recomputeCoupleResolutions(coupleId) {
  const {
    BoundaryCategory,
    UserBoundaryPreference,
    CoupleBoundaryResolution,
    CoupleMember,
  } = require('../models');

  const members = await CoupleMember.findAll({ where: { couple_id: coupleId } });
  const categories = await BoundaryCategory.findAll({ where: { is_active: true } });
  const prefs = await UserBoundaryPreference.findAll({ where: { couple_id: coupleId } });

  const byUserCat = new Map();
  for (const p of prefs) {
    byUserCat.set(`${p.user_id}:${p.category_id}`, p.answer);
  }

  const now = new Date();
  for (const cat of categories) {
    const answers = members.map((m) => byUserCat.get(`${m.user_id}:${cat.id}`)).filter(Boolean);
    const resolved_status = resolveStatus(answers);
    await CoupleBoundaryResolution.upsert({
      couple_id: coupleId,
      category_id: cat.id,
      resolved_status,
      recomputed_at: now,
    });
  }
}

function isReconsentRequired(updatedAt, days) {
  if (!updatedAt) return true;
  const ms = days * 24 * 60 * 60 * 1000;
  return Date.now() - new Date(updatedAt).getTime() > ms;
}

module.exports = { resolveStatus, recomputeCoupleResolutions, isReconsentRequired };
