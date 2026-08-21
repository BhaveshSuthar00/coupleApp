const { test } = require('node:test');
const assert = require('node:assert/strict');
const { encryptChatPlaintext, decryptChatFields, loadDekStore } = require('./crypto');

test('chat encrypt produces required fields and round-trips plaintext', () => {
  const enc = encryptChatPlaintext('hello');
  assert.ok(enc.body_ciphertext);
  assert.ok(enc.body_iv);
  assert.ok(enc.body_auth_tag);
  assert.equal(typeof enc.dek_version, 'number');
  assert.notEqual(enc.dek_version, null);
  assert.equal(
    decryptChatFields({
      bodyCiphertext: enc.body_ciphertext,
      bodyIv: enc.body_iv,
      bodyAuthTag: enc.body_auth_tag,
      dekVersion: enc.dek_version,
    }),
    'hello'
  );
});

test('production refuses to mint a DEK when the store file is missing', () => {
  const fsApi = {
    existsSync() {
      return false;
    },
    writeFileSync() {
      throw new Error('must not mint');
    },
    readFileSync() {
      throw new Error('missing');
    },
  };
  assert.throws(
    () => loadDekStore({ filePath: '/tmp/missing-dek-store.json', nodeEnv: 'production', fsApi }),
    /refusing to mint/
  );
});
