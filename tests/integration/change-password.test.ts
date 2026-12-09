import test from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '@/app/api/auth/change-password/route';

test('change password rejects malformed bodies and requires an authenticated session', async () => {
  const request = (body: unknown) => new Request('http://localhost/api/auth/change-password', {
    method: 'POST', body: JSON.stringify(body),
  });
  assert.equal((await POST(request(null))).status, 400);
  assert.equal((await POST(request({ currentPassword: 'old', newPassword: 'weak', confirmPassword: 'weak' }))).status, 400);
  assert.equal((await POST(request({
    currentPassword: 'old', newPassword: 'SecureReplacement!23', confirmPassword: 'SecureReplacement!23',
  }))).status, 401);
});
