const { test } = require('node:test');
const assert = require('node:assert/strict');
const { clientError } = require('./error');

test('Sequelize validation errors are not returned to the client', () => {
  const err = new Error(
    'notNull Violation: ChatMessage.body_ciphertext cannot be null'
  );
  err.name = 'SequelizeValidationError';
  const payload = clientError(err);
  assert.equal(payload.status, 500);
  assert.equal(payload.error, 'send_failed');
  assert.equal(payload.message, 'server_error');
  assert.equal(JSON.stringify(payload).includes('body_ciphertext'), false);
});

test('domain errors keep their public code', () => {
  const err = new Error('empty_message');
  err.status = 400;
  err.code = 'empty_message';
  const payload = clientError(err);
  assert.equal(payload.status, 400);
  assert.equal(payload.error, 'empty_message');
});
