const express = require('express');
const argon2 = require('argon2');
const { UserDevice } = require('../../models');
const { requireAuth } = require('../../middleware/auth');
const { asyncHandler } = require('../../middleware/error');
const { requireCoupleMember } = require('../../services/couples');
const { presentDevice, listVisibleDevices, buildAccountExport } = require('../../services/trust');
const { normalizeAvatarKey, AVATARS } = require('../../services/avatars');

const router = express.Router();
router.use(requireAuth);

router.get('/avatars', (req, res) => {
  res.json({ avatars: AVATARS });
});

router.put(
  '/profile',
  asyncHandler(async (req, res) => {
    const key = Object.prototype.hasOwnProperty.call(req.body || {}, 'avatar_key')
      ? normalizeAvatarKey(req.body.avatar_key)
      : undefined;
    if (req.body?.avatar_key != null && req.body.avatar_key !== '' && !key) {
      return res.status(400).json({ error: 'invalid_avatar' });
    }
    if (key) req.user.avatar_key = key;
    const name = String(req.body?.display_name || '').trim();
    if (name) req.user.display_name = name.slice(0, 100);
    await req.user.save();
    res.json({
      user: {
        id: req.user.id,
        email: req.user.email,
        display_name: req.user.display_name,
        avatar_key: req.user.avatar_key || null,
        totp_enabled: req.user.totp_enabled,
        email_verified_at: req.user.email_verified_at,
        status: req.user.status,
      },
    });
  })
);

router.get(
  '/devices',
  asyncHandler(async (req, res) => {
    res.json({ devices: await listVisibleDevices(req.user.id) });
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
    res.json({ ok: true, device: presentDevice(device) });
  })
);

router.get(
  '/export',
  asyncHandler(async (req, res) => {
    res.json(await buildAccountExport(req.user));
  })
);

router.post(
  '/account/delete',
  asyncHandler(async (req, res) => {
    const password = String(req.body?.password || '');
    let ok = false;
    try {
      ok = password.length > 0 && await argon2.verify(req.user.password_hash, password);
    } catch {
      ok = false;
    }
    if (!ok) return res.status(401).json({ error: 'invalid_credentials' });
    await UserDevice.update({ revoked_at: new Date() }, { where: { user_id: req.user.id } });
    const couple = await requireCoupleMember(req.user.id).catch(() => null);
    if (couple && couple.status !== 'unlinked') {
      couple.status = 'unlinked';
      await couple.save();
    }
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
    const { CoupleTierUnlock } = require('../../models');
    const unlocks = await CoupleTierUnlock.findAll({ where: { couple_id: couple.id } });
    res.json({ current_tier_id: couple.current_tier_id, unlocks });
  })
);

module.exports = router;
