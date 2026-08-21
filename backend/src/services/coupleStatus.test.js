const { test } = require('node:test');
const assert = require('node:assert/strict');
const { resumeStatusFromMembers, canPauseCouple } = require('./coupleStatus');

test('resume restores pending when partner has not accepted', () => {
  assert.equal(
    resumeStatusFromMembers([{ accepted_at: new Date() }, { accepted_at: null }]),
    'pending'
  );
});

test('resume restores active when both accepted', () => {
  assert.equal(
    resumeStatusFromMembers([{ accepted_at: new Date() }, { accepted_at: new Date() }]),
    'active'
  );
});

test('pause only allowed for active or already paused couples', () => {
  assert.equal(canPauseCouple('pending'), false);
  assert.equal(canPauseCouple('active'), true);
  assert.equal(canPauseCouple('paused'), true);
  assert.equal(canPauseCouple('unlinked'), false);
});
