import { useActiveAccountFixtures } from '../helpers/account-fixtures';
import test from 'node:test';
import assert from 'node:assert/strict';
import { POST as createLink } from '@/app/api/student/fees/razorpay/create-link/route';
import { POST as verifyPayment } from '@/app/api/student/fees/razorpay/verify-payment/route';
import { createSessionToken } from '@/lib/jwt';
import { Role } from '@/types';

test('student payment routes reject sessions for staff before contacting Razorpay', async (t) => {
  useActiveAccountFixtures(t, [
    { userId: '33333333-3333-4333-8333-333333333332', tenantId: '11111111-1111-4111-8111-111111111111', type: 'staff' },
  ]);
  const token = await createSessionToken({
    sub: '33333333-3333-4333-8333-333333333332', role: Role.TEACHER, tenantId: '11111111-1111-4111-8111-111111111111', email: 'staff@example.invalid',
  });
  for (const handler of [createLink, verifyPayment]) {
    const response = await handler(new Request('http://localhost/api/student/fees', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amountInRupees: 100 }),
    }));
    assert.equal(response.status, 403);
  }
});
