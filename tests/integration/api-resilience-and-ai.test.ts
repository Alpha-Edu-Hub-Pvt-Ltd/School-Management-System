import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import { POST as postAuthLogin } from '@/app/api/auth/login/route';
import { POST as postRazorpayWebhook } from '@/app/api/webhooks/razorpay/route';
import { GET as getHealthReady } from '@/app/api/health/ready/route';
import { GET as getAiChat } from '@/app/api/ai/chat/route';
import { GET as getAiInsights } from '@/app/api/ai/insights/route';
import { GET as getAiConversations } from '@/app/api/ai/conversations/route';
import { POST as postAiExecute } from '@/app/api/ai/actions/execute/route';
import { POST as postContact } from '@/app/api/contact/route';

test('POST /api/auth/login returns 400 on malformed JSON and 403 for superadmin password login', async () => {
  const malformedReq = new Request('http://localhost/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{invalid-json',
  });
  const malformedRes = await postAuthLogin(malformedReq);
  assert.equal(malformedRes.status, 400);
  const malformedBody = await malformedRes.json();
  assert.equal(malformedBody.success, false);

  const invalidSchemaReq = new Request('http://localhost/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'not-an-email', password: '' }),
  });
  const schemaRes = await postAuthLogin(invalidSchemaReq);
  assert.equal(schemaRes.status, 400);

  const superAdminReq = new Request('http://localhost/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'superadmin@alphaeduhub.in', password: 'Password123!' }),
  });
  const superAdminRes = await postAuthLogin(superAdminReq);
  assert.equal(superAdminRes.status, 403);
});

test('POST /api/webhooks/razorpay validates secret configuration and HMAC-SHA256 signatures', async () => {
  const prevSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

  try {
    // 1. Unconfigured secret -> 503
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    const unconfiguredRes = await postRazorpayWebhook(
      new Request('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        body: '{}',
      })
    );
    assert.equal(unconfiguredRes.status, 503);

    // 2. Missing signature -> 401
    process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret_12345';
    const missingSigRes = await postRazorpayWebhook(
      new Request('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        body: JSON.stringify({ event: 'payment.authorized' }),
      })
    );
    assert.equal(missingSigRes.status, 401);

    // 3. Invalid signature -> 400
    const badSigRes = await postRazorpayWebhook(
      new Request('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        headers: { 'x-razorpay-signature': 'deadbeef' },
        body: JSON.stringify({ event: 'payment.authorized' }),
      })
    );
    assert.equal(badSigRes.status, 400);

    // 4. Valid HMAC signature with non-settlement event -> 200
    const payloadStr = JSON.stringify({ event: 'payment.authorized', payload: {} });
    const validSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(payloadStr)
      .digest('hex');

    const validRes = await postRazorpayWebhook(
      new Request('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        headers: { 'x-razorpay-signature': validSig },
        body: payloadStr,
      })
    );
    assert.equal(validRes.status, 200);
    const validJson = await validRes.json();
    assert.equal(validJson.received, true);
  } finally {
    if (prevSecret === undefined) {
      delete process.env.RAZORPAY_WEBHOOK_SECRET;
    } else {
      process.env.RAZORPAY_WEBHOOK_SECRET = prevSecret;
    }
  }
});

test('Unauthenticated AI endpoints consistently reject with 401', async () => {
  const chatRes = await getAiChat(new Request('http://localhost/api/ai/chat?currentPath=/institution'));
  assert.equal(chatRes.status, 401);

  const insightsRes = await getAiInsights();
  assert.equal(insightsRes.status, 401);

  const convRes = await getAiConversations();
  assert.equal(convRes.status, 401);

  const execRes = await postAiExecute(
    new Request('http://localhost/api/ai/actions/execute', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ actionType: 'SEND_NOTICE', payload: {} }),
    })
  );
  assert.equal(execRes.status, 401);
});

test('GET /api/health/ready returns explicit ready (200) or degraded (503) JSON structure', async () => {
  const res = await getHealthReady();
  assert.ok(res.status === 200 || res.status === 503, `Unexpected health status ${res.status}`);
  const body = await res.json();
  assert.ok(body.status === 'ready' || body.status === 'degraded');
  assert.ok(body.checks && typeof body.checks === 'object');
  assert.ok('database' in body.checks);
  assert.ok('redis' in body.checks);
  assert.ok(typeof body.timestamp === 'string');
});

test('POST /api/contact validates malformed JSON, missing fields, and invalid email with 400', async () => {
  const badJsonRes = await postContact(
    new Request('http://localhost/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{not-valid-json',
    })
  );
  assert.equal(badJsonRes.status, 400);

  const missingRes = await postContact(
    new Request('http://localhost/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Principal', email: 'principal@school.edu' }),
    })
  );
  assert.equal(missingRes.status, 400);

  const invalidEmailRes = await postContact(
    new Request('http://localhost/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Principal',
        school: 'Demo Public School',
        email: 'bad-email',
        phone: '9876543210',
        message: 'Demo request',
      }),
    })
  );
  assert.equal(invalidEmailRes.status, 400);
});
