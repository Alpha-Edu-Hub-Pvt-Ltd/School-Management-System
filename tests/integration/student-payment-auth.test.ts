import { useActiveAccountFixtures } from '../helpers/account-fixtures';
import test from 'node:test';
import assert from 'node:assert/strict';
import { POST as createLink } from '@/app/api/student/fees/razorpay/create-link/route';
import { POST as verifyPayment } from '@/app/api/student/fees/razorpay/verify-payment/route';
import { createSessionToken } from '@/lib/jwt';
import { Role } from '@/types';

test('student payment routes reject sessions for staff before contacting Razorpay', async (t) => {
  useActiveAccountFixtures(t, [
    { userId: 'staff-test-user', tenantId: 'qa-campus', type: 'staff' },
  ]);
  const token = await createSessionToken({
    sub: 'staff-test-user', role: Role.TEACHER, tenantId: 'qa-campus', email: 'staff@example.invalid',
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
