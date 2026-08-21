const AVATARS = [
  { key: 'heart', glyph: '❤️' },
  { key: 'spark', glyph: '✨' },
  { key: 'rose', glyph: '🌹' },
  { key: 'kiss', glyph: '💋' },
  { key: 'star', glyph: '⭐' },
  { key: 'moon', glyph: '🌙' },
  { key: 'sun', glyph: '☀️' },
  { key: 'fire', glyph: '🔥' },
  { key: 'butterfly', glyph: '🦋' },
  { key: 'cat', glyph: '🐱' },
  { key: 'fox', glyph: '🦊' },
  { key: 'panda', glyph: '🐼' },
  { key: 'wolf', glyph: '🐺' },
  { key: 'music', glyph: '🎵' },
  { key: 'coffee', glyph: '☕' },
  { key: 'peach', glyph: '🍑' },
];

const AVATAR_KEYS = new Set(['initial', ...AVATARS.map((a) => a.key)]);

function normalizeAvatarKey(value) {
  const key = String(value || '').trim().toLowerCase();
  if (key === '' || key === 'none' || key === 'letter') return 'initial';
  if (!AVATAR_KEYS.has(key)) return null;
  return key;
}

function glyphForAvatar(key) {
  if (!key || key === 'initial') return null;
  const found = AVATARS.find((a) => a.key === key);
  return found ? found.glyph : null;
}

async function ensureAvatarColumn() {
  const { sequelize } = require('../models');
  const [cols] = await sequelize.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'avatar_key'`
  );
  if (cols.length) return;
  await sequelize.query('ALTER TABLE users ADD COLUMN avatar_key VARCHAR(40) NULL AFTER display_name');
}

module.exports = { AVATARS, normalizeAvatarKey, glyphForAvatar, ensureAvatarColumn };
