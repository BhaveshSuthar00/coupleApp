const express = require('express');
const { UserDevice, CoupleTierUnlock } = require('../../models');
const { requireAuth } = require('../../middleware/auth');
const { asyncHandler } = require('../../middleware/error');
const { requireCoupleMember } = require('../../services/couples');

const router = express.Router();
router.use(requireAuth);

router.get(
  '/devices',
  asyncHandler(async (req, res) => {
    const devices = await UserDevice.findAll({
      where: { user_id: req.user.id },
      order: [['id', 'DESC']],
    });
    res.json({
      devices: devices.map((d) => ({
        id: d.id,
        device_label: d.device_label,
        last_seen_at: d.last_seen_at,
        revoked_at: d.revoked_at,
        created_at: d.created_at,
      })),
    });
  })
);

router.delete(
  '/devices/:id',
  asyncHandler(async (req, res) => {
    const device = await UserDevice.findOne({
      where: { id: req.params.id, user_id: req.user.id },
    });
    if (!device) return res.status(404).json({ error: 'not_found' });
    device.revoked_at = new Date();
    await device.save();
    res.json({ ok: true });
  })
);

router.get(
  '/export',
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id).catch(() => null);
    const unlocks = couple
      ? await CoupleTierUnlock.findAll({ where: { couple_id: couple.id } })
      : [];
    res.json({
      exported_at: new Date().toISOString(),
      user: {
        id: req.user.id,
        email: req.user.email,
        display_name: req.user.display_name,
        date_of_birth: req.user.date_of_birth,
        created_at: req.user.created_at,
      },
      couple: couple
        ? { id: couple.id, status: couple.status, streak_days: couple.streak_days, unlocks }
        : null,
    });
  })
);

router.delete(
  '/account',
  asyncHandler(async (req, res) => {
    await UserDevice.update({ revoked_at: new Date() }, { where: { user_id: req.user.id } });
    req.user.status = 'deleted';
    req.user.email = `deleted-${req.user.id}@invalid.local`;
    req.user.display_name = 'Deleted user';
    await req.user.save();
    await req.user.destroy();
    res.json({ ok: true });
  })
);

router.get(
  '/me/tiers',
  asyncHandler(async (req, res) => {
    const couple = await requireCoupleMember(req.user.id);
    const unlocks = await CoupleTierUnlock.findAll({ where: { couple_id: couple.id } });
    res.json({ current_tier_id: couple.current_tier_id, unlocks });
  })
);

module.exports = router;
