const test = require('node:test');
const assert = require('node:assert/strict');
const { daysTogether, yearsTogether, nextAnniversary, parseDateOnly, normalizeBondType } = require('./together');

test('rejects invalid together dates', () => {
  assert.equal(parseDateOnly('2026-13-01'), null);
  assert.equal(parseDateOnly('nope'), null);
  assert.equal(daysTogether('2026-08-22', new Date(2026, 7, 21)), null);
});

test('counts days and years from the anniversary date', () => {
  const now = new Date(2026, 7, 21);
  assert.equal(daysTogether('2026-08-21', now), 0);
  assert.equal(daysTogether('2026-08-20', now), 1);
  assert.equal(daysTogether('2024-08-21', now), 730);
  assert.equal(yearsTogether('2024-08-21', now), 2);
  assert.equal(yearsTogether('2024-08-22', now), 1);
});

test('next anniversary is today or the next occurrence', () => {
  const now = new Date(2026, 7, 21);
  assert.deepEqual(nextAnniversary('2024-08-21', now), { date: '2026-08-21', days: 0 });
  assert.deepEqual(nextAnniversary('2024-08-22', now), { date: '2026-08-22', days: 1 });
  assert.deepEqual(nextAnniversary('2024-01-10', now), { date: '2027-01-10', days: 142 });
});

test('normalizes bond type', () => {
  assert.equal(normalizeBondType('Married'), 'married');
  assert.equal(normalizeBondType('friends'), null);
});
