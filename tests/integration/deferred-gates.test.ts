import { useActiveAccountFixtures } from '../helpers/account-fixtures';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionToken } from '@/lib/jwt';
import { Role } from '@/types';
import { POST as googleSignIn } from '@/app/api/auth/google/route';
import { GET as supabaseOAuthCallback } from '@/app/api/auth/callback/supabase/route';
import { POST as studentCreateLink } from '@/app/api/student/fees/razorpay/create-link/route';
import { POST as studentVerifyPayment } from '@/app/api/student/fees/razorpay/verify-payment/route';
import { POST as billingCreateOrder } from '@/app/api/institution/billing/create-order/route';

test('deferred external flows remain disabled for customers when ENABLE_GOOGLE_OAUTH and ENABLE_RAZORPAY_CHECKOUT are unset', async (t) => {
  useActiveAccountFixtures(t, [
    { userId: '55555555-5555-4555-8555-555555555551', tenantId: '11111111-1111-4111-8111-111111111111', type: 'student' },
    { userId: '11111111-1111-4111-8111-111111111111', tenantId: '11111111-1111-4111-8111-111111111111', type: 'institution' },
  ]);
  const prevGoogle = process.env.ENABLE_GOOGLE_OAUTH;
  const prevRazorpay = process.env.ENABLE_RAZORPAY_CHECKOUT;
  delete process.env.ENABLE_GOOGLE_OAUTH;
  delete process.env.ENABLE_RAZORPAY_CHECKOUT;

  try {
    const googleRes = await googleSignIn(
      new Request('http://localhost:3000/api/auth/google', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential: 'fake-google-id-token' }),
      })
    );
    assert.equal(googleRes.status, 503);

    const callbackRes = await supabaseOAuthCallback(
      new Request('http://localhost:3000/api/auth/callback/supabase?code=sample-code&next=/new-superadmin')
    );
    assert.equal(callbackRes.status, 307);
    assert.match(callbackRes.headers.get('location') || '', /Google%20OAuth%20sign-in%20is%20temporarily%20disabled/);

    const studentToken = await createSessionToken({
      sub: '55555555-5555-4555-8555-555555555551',
      role: Role.STUDENT,
      tenantId: '11111111-1111-4111-8111-111111111111',
      email: 'student@schoola.edu.invalid',
    });

    const linkRes = await studentCreateLink(
      new Request('http://localhost:3000/api/student/fees/razorpay/create-link', {
        method: 'POST',
        headers: { Authorization: `Bearer ${studentToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({ amountInRupees: 500 }),
      })
    );
    assert.equal(linkRes.status, 503);

    const verifyRes = await studentVerifyPayment(
      new Request('http://localhost:3000/api/student/fees/razorpay/verify-payment', {
        method: 'POST',
        headers: { Authorization: `Bearer ${studentToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({ paymentLinkId: 'plink_123', studentCode: 'STU-A-01' }),
      })
    );
    assert.equal(verifyRes.status, 503);

    const adminToken = await createSessionToken({
      sub: '11111111-1111-4111-8111-111111111111',
      role: Role.ADMIN,
      tenantId: '11111111-1111-4111-8111-111111111111',
      email: 'admin@schoola.edu.invalid',
    });

    const orderRes = await billingCreateOrder(
      new Request('http://localhost:3000/api/institution/billing/create-order', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({ institution_id: '11111111-1111-4111-8111-111111111111' }),
      })
    );
    assert.equal(orderRes.status, 503);
  } finally {
    if (prevGoogle !== undefined) process.env.ENABLE_GOOGLE_OAUTH = prevGoogle;
    if (prevRazorpay !== undefined) process.env.ENABLE_RAZORPAY_CHECKOUT = prevRazorpay;
  }
});
