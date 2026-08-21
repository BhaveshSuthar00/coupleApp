const express = require('express');
const argon2 = require('argon2');
const { authenticator } = require('otplib');
const { z } = require('zod');
const { User, UserDevice } = require('../../models');
const {
  signAccessToken,
  generateRefreshToken,
  hashToken,
  accessExpiresInSeconds,
  emailVerifyToken,
  verifyEmailToken,
} = require('../../services/tokens');
const { sendVerifyEmail } = require('../../services/mail');
const { requireAuth } = require('../../middleware/auth');
const { signupLimiter, loginLimiter, refreshLimiter } = require('../../middleware/rateLimits');
const { asyncHandler } = require('../../middleware/error');
const qrcode = require('qrcode');

const router = express.Router();

function ageYears(dob) {
  const d = new Date(dob);
  const now = new Date();
  let age = now.getUTCFullYear() - d.getUTCFullYear();
  const m = now.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age -= 1;
  return age;
}

async function issueTokens(user, deviceLabel) {
  const refreshToken = generateRefreshToken();
  const device = await UserDevice.create({
    user_id: user.id,
    device_label: deviceLabel || 'web',
    refresh_token_hash: hashToken(refreshToken),
    last_seen_at: new Date(),
  });
  return {
    accessToken: signAccessToken(user),
    refreshToken,
    expiresIn: accessExpiresInSeconds(),
    deviceId: device.id,
  };
}

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(10),
  display_name: z.string().min(1).max(100),
  date_of_birth: z.string(),
});

router.post(
  '/signup',
  signupLimiter,
  asyncHandler(async (req, res) => {
    const body = signupSchema.parse(req.body);
    if (ageYears(body.date_of_birth) < 18) {
      return res.status(400).json({ error: 'must_be_18' });
    }
    const existing = await User.findOne({ where: { email: body.email.toLowerCase() } });
    if (existing) return res.status(409).json({ error: 'email_taken' });
    const user = await User.create({
      email: body.email.toLowerCase(),
      password_hash: await argon2.hash(body.password, { type: argon2.argon2id }),
      display_name: body.display_name,
      date_of_birth: body.date_of_birth,
      age_verified_at: new Date(),
      age_verification_method: 'dob_self',
      status: 'active',
    });
    const token = emailVerifyToken(user.id);
    const verifyUrl = sendVerifyEmail(user, token);
    const tokens = await issueTokens(user, req.body.device_label);
    res.status(201).json({
      ...tokens,
      user: publicUser(user),
      verifyUrl: process.env.NODE_ENV === 'production' ? undefined : verifyUrl,
    });
  })
);

router.post(
  '/verify-email',
  asyncHandler(async (req, res) => {
    const token = req.body.token;
    const payload = verifyEmailToken(token);
    const user = await User.findByPk(payload.sub);
    if (!user) return res.status(404).json({ error: 'not_found' });
    user.email_verified_at = new Date();
    await user.save();
    res.json({ user: publicUser(user), ...await issueTokens(user, 'web') });
  })
);

router.post(
  '/login',
  loginLimiter,
  asyncHandler(async (req, res) => {
    const { email, password, totp, device_label } = req.body || {};
    const user = await User.findOne({ where: { email: String(email || '').toLowerCase() } });
    if (!user) return res.status(401).json({ error: 'invalid_credentials' });
    const ok = await argon2.verify(user.password_hash, String(password || ''));
    if (!ok) return res.status(401).json({ error: 'invalid_credentials' });
    if (user.status !== 'active') return res.status(403).json({ error: 'account_disabled' });
    if (user.totp_enabled) {
      if (!totp) return res.status(401).json({ error: 'totp_required' });
      const secret = user.getTotpSecretPlain();
      if (!authenticator.check(String(totp), secret)) {
        return res.status(401).json({ error: 'invalid_totp' });
      }
    }
    res.json({ user: publicUser(user), ...(await issueTokens(user, device_label)) });
  })
);

router.post(
  '/refresh',
  refreshLimiter,
  asyncHandler(async (req, res) => {
    const refreshToken = req.body?.refreshToken;
    if (!refreshToken) return res.status(400).json({ error: 'missing_refresh' });
    const hash = hashToken(refreshToken);
    const device = await UserDevice.findOne({ where: { refresh_token_hash: hash } });
    if (!device || device.revoked_at) {
      if (device) {
        await UserDevice.update({ revoked_at: new Date() }, { where: { user_id: device.user_id } });
      }
      return res.status(401).json({ error: 'invalid_refresh' });
    }
    const user = await User.findByPk(device.user_id);
    if (!user || user.status !== 'active') return res.status(401).json({ error: 'unauthorized' });
    const refreshTokenNext = generateRefreshToken();
    device.refresh_token_hash = hashToken(refreshTokenNext);
    device.last_seen_at = new Date();
    await device.save();
    res.json({
      user: publicUser(user),
      accessToken: signAccessToken(user),
      refreshToken: refreshTokenNext,
      expiresIn: accessExpiresInSeconds(),
      deviceId: device.id,
    });
  })
);

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const refreshToken = req.body?.refreshToken;
    if (refreshToken) {
      await UserDevice.update(
        { revoked_at: new Date() },
        { where: { refresh_token_hash: hashToken(refreshToken) } }
      );
    }
    res.json({ ok: true });
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ user: publicUser(req.user) });
  })
);

router.post(
  '/2fa/setup',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (req.user.totp_enabled) {
      return res.status(400).json({ error: 'totp_already_enabled' });
    }
    const secret = authenticator.generateSecret();
    req.user.totp_secret = secret;
    await req.user.save();
    const otpauth = authenticator.keyuri(req.user.email, 'Couples', secret);
    const qrDataUrl = await qrcode.toDataURL(otpauth);
    res.json({ otpauth, qrDataUrl });
  })
);

router.post(
  '/2fa/confirm',
  requireAuth,
  asyncHandler(async (req, res) => {
    const secret = req.user.getTotpSecretPlain();
    if (!secret || !authenticator.check(String(req.body.totp || ''), secret)) {
      return res.status(400).json({ error: 'invalid_totp' });
    }
    req.user.totp_enabled = true;
    await req.user.save();
    res.json({ user: publicUser(req.user) });
  })
);

router.post(
  '/2fa/disable',
  requireAuth,
  asyncHandler(async (req, res) => {
    const ok = await argon2.verify(req.user.password_hash, String(req.body.password || ''));
    if (!ok) return res.status(401).json({ error: 'invalid_credentials' });
    if (!authenticator.check(String(req.body.totp || ''), req.user.getTotpSecretPlain())) {
      return res.status(400).json({ error: 'invalid_totp' });
    }
    req.user.totp_enabled = false;
    req.user.totp_secret = null;
    await req.user.save();
    res.json({ user: publicUser(req.user) });
  })
);

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    display_name: user.display_name,
    avatar_key: user.avatar_key || null,
    email_verified_at: user.email_verified_at,
    totp_enabled: user.totp_enabled,
    status: user.status,
    age_verified_at: user.age_verified_at,
  };
}

module.exports = router;
