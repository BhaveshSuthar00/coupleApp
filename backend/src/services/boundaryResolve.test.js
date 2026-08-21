const { test } = require('node:test');
const assert = require('node:assert/strict');
const { resolveStatus, isReconsentRequired } = require('./boundaryResolve');

test('legal ack is allowed only when both answers are yes', () => {
  assert.equal(resolveStatus(['yes', 'yes']), 'allowed');
  assert.equal(resolveStatus(['yes', 'maybe']), 'soft');
  assert.equal(resolveStatus(['yes', 'no']), 'blocked');
  assert.equal(resolveStatus(['yes']), 'blocked');
});

test('reconsent is required when the preference is missing or old', () => {
  assert.equal(isReconsentRequired(null, 75), true);
  assert.equal(isReconsentRequired(new Date(), 75), false);
  assert.equal(isReconsentRequired(new Date('2020-01-01'), 75), true);
});
