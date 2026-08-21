const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isPaidEntitlement, statusFromBillingEvent } = require('./couples');

const now = Date.parse('2026-08-21T00:00:00Z');

test('isPaidEntitlement requires active or trialing and a future period end', () => {
  assert.equal(isPaidEntitlement(null, now), false);
  assert.equal(
    isPaidEntitlement({ status: 'active', current_period_end: '2026-09-01T00:00:00Z' }, now),
    true
  );
  assert.equal(
    isPaidEntitlement({ status: 'trialing', current_period_end: '2026-09-01T00:00:00Z' }, now),
    true
  );
  assert.equal(
    isPaidEntitlement({ status: 'canceled', current_period_end: '2026-09-01T00:00:00Z' }, now),
    false
  );
  assert.equal(
    isPaidEntitlement({ status: 'past_due', current_period_end: '2026-09-01T00:00:00Z' }, now),
    false
  );
  assert.equal(
    isPaidEntitlement({ status: 'active', current_period_end: '2026-08-01T00:00:00Z' }, now),
    false
  );
});

test('latest canceled row is unpaid even if an older active row still exists', () => {
  const rows = [
    { id: 1, status: 'active', current_period_end: '2026-09-01T00:00:00Z' },
    { id: 2, status: 'canceled', current_period_end: '2026-09-01T00:00:00Z' },
  ];
  const latest = [...rows].sort((a, b) => b.id - a.id)[0];
  assert.equal(isPaidEntitlement(latest, now), false);
});

test('statusFromBillingEvent maps provider events', () => {
  assert.equal(statusFromBillingEvent('NewSaleSuccess'), 'active');
  assert.equal(statusFromBillingEvent('Trial'), 'trialing');
  assert.equal(statusFromBillingEvent('Cancellation'), 'canceled');
  assert.equal(statusFromBillingEvent('RenewalFailure'), 'past_due');
  assert.equal(statusFromBillingEvent('Expiration'), 'past_due');
});
