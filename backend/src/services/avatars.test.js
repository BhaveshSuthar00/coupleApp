const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeAvatarKey, glyphForAvatar } = require('./avatars');

test('normalizeAvatarKey accepts known presets only', () => {
  assert.equal(normalizeAvatarKey('heart'), 'heart');
  assert.equal(normalizeAvatarKey('ROSE'), 'rose');
  assert.equal(normalizeAvatarKey('initial'), 'initial');
  assert.equal(normalizeAvatarKey(''), 'initial');
  assert.equal(normalizeAvatarKey('nope'), null);
});

test('glyphForAvatar maps keys to emoji', () => {
  assert.equal(glyphForAvatar('heart'), '❤️');
  assert.equal(glyphForAvatar('initial'), null);
  assert.equal(glyphForAvatar('unknown'), null);
});
