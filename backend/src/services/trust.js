const { Op } = require('sequelize');
const {
  UserDevice,
  CoupleTierUnlock,
  MoodCheckin,
  UserBoundaryPreference,
  BoundaryCategory,
} = require('../models');
const { requireCoupleMember } = require('./couples');

function startOfCalendarDay(now = new Date()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d;
}

function isSameCalendarDay(value, now = new Date()) {
  if (!value) return false;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === now.getFullYear()
    && d.getMonth() === now.getMonth()
    && d.getDate() === now.getDate()
  );
}

function presentDevice(row) {
  return {
    id: row.id,
    device_label: row.device_label || 'This browser',
    last_seen_at: row.last_seen_at,
    revoked_at: row.revoked_at,
    created_at: row.created_at,
    active: !row.revoked_at,
  };
}

function keepDeviceForToday(row, now = new Date()) {
  if (!row.revoked_at) return true;
  return isSameCalendarDay(row.revoked_at || row.last_seen_at || row.created_at, now);
}

function extraRevokedIdsToDrop(rows, now = new Date()) {
  const start = startOfCalendarDay(now);
  const extra = [];
  const seen = new Set();
  const sorted = [...rows].sort((a, b) => Number(b.id) - Number(a.id));
  for (const row of sorted) {
    if (!row.revoked_at) continue;
    if (new Date(row.revoked_at) < start) {
      extra.push(row.id);
      continue;
    }
    const key = String(row.device_label || 'web');
    if (seen.has(key)) extra.push(row.id);
    else seen.add(key);
  }
  return extra;
}

async function pruneOldRevokedDevices(userId, now = new Date()) {
  await UserDevice.destroy({
    where: {
      user_id: userId,
      revoked_at: { [Op.ne]: null, [Op.lt]: startOfCalendarDay(now) },
    },
  });
  const revokedToday = await UserDevice.findAll({
    where: {
      user_id: userId,
      revoked_at: { [Op.ne]: null, [Op.gte]: startOfCalendarDay(now) },
    },
    order: [['id', 'DESC']],
  });
  const extraIds = extraRevokedIdsToDrop(revokedToday, now);
  if (extraIds.length) {
    await UserDevice.destroy({ where: { id: extraIds } });
  }
}

async function listVisibleDevices(userId, now = new Date()) {
  await pruneOldRevokedDevices(userId, now);
  const devices = await UserDevice.findAll({
    where: { user_id: userId },
    order: [['id', 'DESC']],
  });
  return devices.filter((row) => keepDeviceForToday(row, now)).map(presentDevice);
}

async function buildAccountExport(user) {
  const couple = await requireCoupleMember(user.id).catch(() => null);
  const unlocks = couple
    ? await CoupleTierUnlock.findAll({ where: { couple_id: couple.id } })
    : [];
  const devices = await listVisibleDevices(user.id);
  const moods = couple
    ? await MoodCheckin.findAll({
        where: { user_id: user.id, couple_id: couple.id },
        order: [['id', 'DESC']],
        limit: 90,
      })
    : [];
  const prefs = couple
    ? await UserBoundaryPreference.findAll({
        where: { user_id: user.id, couple_id: couple.id },
        include: [{ model: BoundaryCategory, attributes: ['slug', 'label'] }],
      })
    : [];
  return {
    exported_at: new Date().toISOString(),
    user: {
      id: user.id,
      email: user.email,
      display_name: user.display_name,
      date_of_birth: user.date_of_birth,
      totp_enabled: Boolean(user.totp_enabled),
      email_verified_at: user.email_verified_at,
      created_at: user.created_at,
    },
    devices,
    boundaries: prefs.map((p) => ({
      category: p.BoundaryCategory?.label || p.BoundaryCategory?.slug || String(p.category_id),
      answer: p.answer,
    })),
    moods: moods.map((m) => ({ mood: m.mood, checkin_date: m.checkin_date })),
    couple: couple
      ? {
          id: couple.id,
          status: couple.status,
          streak_days: couple.streak_days,
          bond_type: couple.bond_type || null,
          together_since: couple.together_since || null,
          unlocks: unlocks.map((u) => ({ tier_id: u.tier_id, unlocked_via: u.unlocked_via })),
        }
      : null,
  };
}

module.exports = {
  presentDevice,
  buildAccountExport,
  startOfCalendarDay,
  isSameCalendarDay,
  keepDeviceForToday,
  extraRevokedIdsToDrop,
  listVisibleDevices,
};
