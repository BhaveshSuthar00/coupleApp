const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ChatMessage } = require('../models');
const { createChatMessage, presentChatMessage } = require('./chat');
const { encryptChatPlaintext } = require('./crypto');

test('createChatMessage rejects blank bodies before insert', async () => {
  await assert.rejects(() => createChatMessage({ threadId: 1, senderId: 1, body: '   ' }), (err) => {
    assert.equal(err.code, 'empty_message');
    assert.equal(err.status, 400);
    return true;
  });
});

test('ChatMessage accepts snake_case ciphertext fields on validate', async () => {
  const enc = encryptChatPlaintext('hello');
  const row = ChatMessage.build({
    thread_id: 1,
    sender_id: 1,
    message_type: 'text',
    body_ciphertext: enc.body_ciphertext,
    body_iv: enc.body_iv,
    body_auth_tag: enc.body_auth_tag,
    dek_version: enc.dek_version,
  });
  await row.validate();
  assert.ok(row.getDataValue('body_ciphertext'));
  assert.equal(row.getDataValue('dek_version'), enc.dek_version);
});

test('setDataValue ciphertext passes validation', async () => {
  const enc = encryptChatPlaintext('hello');
  const row = ChatMessage.build({
    thread_id: 1,
    sender_id: 1,
    message_type: 'text',
  });
  row.setDataValue('body_ciphertext', enc.body_ciphertext);
  row.setDataValue('body_iv', enc.body_iv);
  row.setDataValue('body_auth_tag', enc.body_auth_tag);
  row.setDataValue('dek_version', enc.dek_version);
  await row.validate();
});

test('presentChatMessage returns decrypted body from crypto fields', () => {
  const enc = encryptChatPlaintext('hello');
  const presented = presentChatMessage({
    id: 9,
    thread_id: 1,
    sender_id: 2,
    message_type: 'text',
    body_ciphertext: enc.body_ciphertext,
    body_iv: enc.body_iv,
    body_auth_tag: enc.body_auth_tag,
    dek_version: enc.dek_version,
    created_at: new Date('2026-01-01T00:00:00Z'),
  });
  assert.equal(presented.body, 'hello');
  assert.equal(presented.id, 9);
});

test('presentChatMessage includes sender avatar from User', () => {
  const enc = encryptChatPlaintext('hi');
  const presented = presentChatMessage({
    id: 4,
    thread_id: 1,
    sender_id: 2,
    message_type: 'text',
    body_ciphertext: enc.body_ciphertext,
    body_iv: enc.body_iv,
    body_auth_tag: enc.body_auth_tag,
    dek_version: enc.dek_version,
    created_at: new Date('2026-01-01T00:00:00Z'),
    User: { display_name: 'Sam', avatar_key: 'rose' },
  });
  assert.equal(presented.sender_avatar, 'rose');
  assert.equal(presented.sender_name, 'Sam');
});
