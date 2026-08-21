const { test } = require('node:test');
const assert = require('node:assert/strict');
const { hoursLeft, describeUnlink, unlinkConfirmDecision } = require('./unlink');

test('hoursLeft is zero when no request exists', () => {
  assert.equal(hoursLeft(null, 48), 0);
});

test('hoursLeft counts remaining cooldown hours', () => {
  const now = Date.parse('2026-08-20T12:00:00Z');
  const requestedAt = '2026-08-19T12:00:00Z';
  assert.equal(hoursLeft(requestedAt, 48, now), 24);
});

test('partner can confirm unlink immediately', () => {
  const decision = unlinkConfirmDecision({
    requestedBy: 1,
    requestedAt: new Date(),
    actorId: 2,
    cooldownHours: 48,
  });
  assert.equal(decision.ok, true);
});

test('requester cannot confirm during cooldown', () => {
  const decision = unlinkConfirmDecision({
    requestedBy: 1,
    requestedAt: new Date(),
    actorId: 1,
    cooldownHours: 48,
  });
  assert.equal(decision.ok, false);
  assert.equal(decision.error, 'cooldown');
  assert.ok(decision.hoursLeft > 47);
});

test('requester can confirm after cooldown', () => {
  const now = Date.parse('2026-08-22T12:00:00Z');
  const decision = unlinkConfirmDecision({
    requestedBy: 1,
    requestedAt: '2026-08-20T12:00:00Z',
    actorId: 1,
    cooldownHours: 48,
    now,
  });
  assert.equal(decision.ok, true);
});

test('confirm without a request is rejected', () => {
  const decision = unlinkConfirmDecision({
    requestedBy: 1,
    requestedAt: null,
    actorId: 2,
    cooldownHours: 48,
  });
  assert.equal(decision.ok, false);
  assert.equal(decision.error, 'no_unlink_request');
});

test('describeUnlink reports requester wait vs partner confirm', () => {
  const now = Date.parse('2026-08-20T12:00:00Z');
  const couple = { unlink_requested_by: 7, unlink_requested_at: '2026-08-20T00:00:00Z' };
  const mine = describeUnlink(couple, 7, 48, now);
  assert.equal(mine.pending, true);
  assert.equal(mine.requested_by_me, true);
  assert.equal(mine.can_confirm, false);
  assert.equal(mine.hours_left, 36);

  const partner = describeUnlink(couple, 8, 48, now);
  assert.equal(partner.requested_by_me, false);
  assert.equal(partner.can_confirm, true);
});
