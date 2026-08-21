const env = require('../config/env');
const {
  UserBoundaryPreference,
  BoundaryCategory,
  CoupleMember,
  CoupleBoundaryResolution,
} = require('../models');
const { isReconsentRequired } = require('./boundaryResolve');
const { hasActiveSubscription } = require('./couples');

async function consentGate(user, couple) {
  if (!user.email_verified_at) {
    return { ok: false, code: 'email_unverified', error: 'email_unverified' };
  }
  if (couple.status === 'paused') {
    return { ok: false, code: 'paused', error: 'paused' };
  }
  if (couple.status !== 'active') {
    return { ok: false, code: 'couple_not_active', error: 'couple_not_active' };
  }
  const legal = await BoundaryCategory.findOne({ where: { slug: 'legal_ack' } });
  if (legal) {
    const res = await CoupleBoundaryResolution.findOne({
      where: { couple_id: couple.id, category_id: legal.id },
    });
    if (!res || res.resolved_status !== 'allowed') {
      return { ok: false, code: 'consent_incomplete', error: 'consent_incomplete' };
    }
    const pref = await UserBoundaryPreference.findOne({
      where: { user_id: user.id, couple_id: couple.id, category_id: legal.id },
    });
    if (isReconsentRequired(pref?.updated_at, env.consentRenewalDays)) {
      return { ok: false, code: 'reconsent_required', error: 'reconsent_required' };
    }
  }
  const cats = await BoundaryCategory.findAll({ where: { is_active: true } });
  const members = await CoupleMember.findAll({ where: { couple_id: couple.id } });
  if (members.length < 2) return { ok: false, code: 'couple_not_active', error: 'couple_not_active' };
  const prefs = await UserBoundaryPreference.findAll({ where: { couple_id: couple.id } });
  for (const m of members) {
    for (const c of cats) {
      const hit = prefs.find((p) => String(p.user_id) === String(m.user_id) && String(p.category_id) === String(c.id));
      if (!hit) return { ok: false, code: 'consent_incomplete', error: 'consent_incomplete' };
    }
  }
  return { ok: true };
}

async function assertCanAccessPaidTier(couple) {
  const ok = await hasActiveSubscription(couple.id);
  return ok;
}

module.exports = { consentGate, assertCanAccessPaidTier };
