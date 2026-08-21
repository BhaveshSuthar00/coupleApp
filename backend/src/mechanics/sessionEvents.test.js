const { test } = require('node:test');
const assert = require('node:assert/strict');
const { presentSessionEvents, consumeExcludeIds } = require('./index');

const events = [
  { id: 1, event_type: 'served', content_item_id: 10, acted_by: 1, response_body: null },
  { id: 2, event_type: 'responded', content_item_id: 10, acted_by: 1, response_body: 'mine' },
  { id: 3, event_type: 'responded', content_item_id: 10, acted_by: 2, response_body: 'secret' },
];

test('blind_reveal hides the partner response until both have answered', () => {
  const partial = events.slice(0, 2);
  const forViewer1 = presentSessionEvents(partial, { mechanic: 'blind_reveal', viewerId: 1 });
  assert.equal(forViewer1[1].response_body, 'mine');
  const forViewer2 = presentSessionEvents(partial, { mechanic: 'blind_reveal', viewerId: 2 });
  assert.equal(forViewer2[1].response_body, null);
  assert.equal(forViewer2[1].hidden, true);
});

test('blind_reveal reveals both bodies after two responses', () => {
  const shown = presentSessionEvents(events, { mechanic: 'blind_reveal', viewerId: 1 });
  assert.equal(shown[2].response_body, 'secret');
  assert.equal(shown[2].hidden, undefined);
});

test('scored_quiz redacts the same way', () => {
  const hidden = presentSessionEvents(events.slice(0, 2), { mechanic: 'scored_quiz', viewerId: 2 });
  assert.equal(hidden[1].response_body, null);
});

test('prompt_response does not redact partner answers', () => {
  const shown = presentSessionEvents(events.slice(0, 2), { mechanic: 'prompt_response', viewerId: 2 });
  assert.equal(shown[1].response_body, 'mine');
});

test('skip excludes items until the unused deck is empty, then recycles skips', () => {
  const history = [
    { event_type: 'skipped', content_item_id: 1 },
    { event_type: 'skipped', content_item_id: 2 },
    { event_type: 'responded', content_item_id: 3 },
  ];
  assert.deepEqual(consumeExcludeIds(history).sort(), [1, 2, 3]);
  assert.deepEqual(consumeExcludeIds(history, { recycleSkipped: true }), [3]);
});

test('merely serving a prompt does not consume it', () => {
  assert.deepEqual(consumeExcludeIds([{ event_type: 'served', content_item_id: 9 }]), []);
});
