import test from 'node:test';
import assert from 'node:assert/strict';
import { requireSigningSecret } from '@/lib/auth/signing-secret';

test('session signing requires configured keys and rejects placeholders', () => {
  for (const name of ['JWT_SECRET', 'SESSION_SECRET'] as const) {
    const original = process.env[name];
    try {
      delete process.env[name];
      assert.throws(() => requireSigningSecret(name), new RegExp(name));
      process.env[name] = 'replace-with-a-long-placeholder-for-local-development';
      assert.throws(() => requireSigningSecret(name), new RegExp(name));
      process.env[name] = 'test-secret-with-at-least-thirty-two-characters';
      assert.equal(requireSigningSecret(name), process.env[name]);
    } finally {
      if (original === undefined) delete process.env[name];
      else process.env[name] = original;
    }
  }
});
