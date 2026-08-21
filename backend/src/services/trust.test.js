const { test } = require('node:test');
const assert = require('node:assert/strict');
const { presentDevice, keepDeviceForToday, isSameCalendarDay, extraRevokedIdsToDrop } = require('./trust');

test('presentDevice never includes refresh token hashes', () => {
  const shown = presentDevice({
    id: 9,
    device_label: 'Chrome on Windows',
    last_seen_at: '2026-08-20T12:00:00Z',
    revoked_at: null,
    created_at: '2026-08-01T12:00:00Z',
    refresh_token_hash: 'secret-hash',
  });
  assert.equal(shown.id, 9);
  assert.equal(shown.device_label, 'Chrome on Windows');
  assert.equal(shown.active, true);
  assert.equal('refresh_token_hash' in shown, false);
  assert.equal(JSON.stringify(shown).includes('secret-hash'), false);
});

test('revoked devices are marked inactive', () => {
  const shown = presentDevice({
    id: 2,
    device_label: null,
    last_seen_at: null,
    revoked_at: '2026-08-20T12:00:00Z',
    created_at: '2026-08-01T12:00:00Z',
  });
  assert.equal(shown.active, false);
  assert.equal(shown.device_label, 'This browser');
});

test('revoked devices from earlier days are not kept for today', () => {
  const now = new Date('2026-08-20T21:00:00');
  assert.equal(
    keepDeviceForToday({ revoked_at: '2026-08-19T09:44:00', last_seen_at: '2026-08-19T09:44:00' }, now),
    false
  );
  assert.equal(
    keepDeviceForToday({ revoked_at: '2026-08-20T09:44:00', last_seen_at: '2026-08-20T09:44:00' }, now),
    true
  );
  assert.equal(keepDeviceForToday({ revoked_at: null, last_seen_at: '2026-01-01' }, now), true);
});

test('duplicate revoked sessions from today keep only the newest per label', () => {
  const now = new Date('2026-08-20T21:00:00');
  const extra = extraRevokedIdsToDrop(
    [
      { id: 1, device_label: 'web', revoked_at: '2026-08-20T09:00:00' },
      { id: 14, device_label: 'web', revoked_at: '2026-08-20T21:00:00' },
      { id: 8, device_label: 'web', revoked_at: '2026-08-20T12:00:00' },
      { id: 3, device_label: 'Chrome on Windows', revoked_at: '2026-08-20T10:00:00' },
    ],
    now
  );
  assert.deepEqual(extra.sort((a, b) => a - b), [1, 8]);
});

test('isSameCalendarDay uses the local calendar date', () => {
  const now = new Date('2026-08-20T23:30:00');
  assert.equal(isSameCalendarDay('2026-08-20T00:10:00', now), true);
  assert.equal(isSameCalendarDay('2026-08-19T23:50:00', now), false);
});
