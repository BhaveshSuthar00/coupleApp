export const AVATARS = [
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

export function avatarGlyph(key) {
  if (!key || key === 'initial') return null;
  return AVATARS.find((a) => a.key === key)?.glyph || null;
}

export function usesLetterAvatar(key) {
  return !key || key === 'initial';
}

export function initialsFrom(name) {
  const text = String(name || '').trim();
  if (!text) return '•';
  return text.slice(0, 1).toUpperCase();
}
