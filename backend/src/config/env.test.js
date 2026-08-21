const { test } = require('node:test');
const assert = require('node:assert/strict');
const { assertProductionSecrets } = require('./env');

test('assertProductionSecrets is a no-op outside production', () => {
  assert.doesNotThrow(() => assertProductionSecrets({ nodeEnv: 'development' }));
});

test('assertProductionSecrets rejects default JWT, master key, internal, and webhook secrets', () => {
  assert.throws(
    () =>
      assertProductionSecrets({
        nodeEnv: 'production',
        jwtAccessSecret: 'dev-access-secret-change-me-32chars!!',
        masterKeyB64: '',
        internalBasicPassword: 'change-me-internal',
        webhookSecret: 'change-me-ccbill',
      }),
    /JWT_ACCESS_SECRET/
  );
});

test('assertProductionSecrets allows explicit production secrets', () => {
  assert.doesNotThrow(() =>
    assertProductionSecrets({
      nodeEnv: 'production',
      jwtAccessSecret: 'a-long-unique-production-jwt-secret!!',
      masterKeyB64: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
      internalBasicPassword: 'ops-password',
      webhookSecret: 'ccbill-webhook-secret',
    })
  );
});
