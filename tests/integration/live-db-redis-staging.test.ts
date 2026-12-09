import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import { Role } from '@/types';
import { createSessionToken } from '@/lib/jwt';
import { getDbPool, query } from '@/lib/db';
import { redis } from '@/lib/redis';
import {
  isSessionRevoked,
  resetMemoryRevocationStore,
  revokeAllUserSessions,
} from '@/lib/session-revocation';
import { authenticateRequest } from '@/lib/auth/guards';

import { GET as getStudents } from '@/app/api/institution/students/route';
import { GET as getNotices, POST as postNotices, PATCH as patchNotices, DELETE as deleteNotices } from '@/app/api/institution/notices/route';
import { GET as getExaminations, DELETE as deleteExaminations } from '@/app/api/institution/examinations/route';
import { GET as getStudentExaminations } from '@/app/api/student/examinations/route';
import { POST as razorpayWebhook } from '@/app/api/webhooks/razorpay/route';
import { POST as postLogout } from '@/app/api/auth/logout/route';
import bcrypt from 'bcryptjs';
import { POST as postLogin } from '@/app/api/auth/login/route';
import { POST as postResetPassword } from '@/app/api/auth/reset-password/route';
import { POST as postBillingVerify } from '@/app/api/institution/billing/verify-payment/route';
import { GET as getFees } from '@/app/api/institution/fees/route';
import { GET as getPayroll } from '@/app/api/institution/payroll/route';
import { GET as getInstitutions } from '@/app/api/institutions/route';
import { GET as getTeacherDashboard } from '@/app/api/teacher/dashboard/route';

const LIVE_STAGING = process.env.RUN_LIVE_STAGING_TESTS === 'true';

const SCHOOL_A = '11111111-1111-4111-8111-111111111111';
const SCHOOL_B = '22222222-2222-4222-8222-222222222222';
const ADMIN_A = '11111111-1111-4111-8111-111111111111';
const STUDENT_A1 = '55555555-5555-4555-8555-555555555551';
const STUDENT_B1 = '66666666-6666-4666-8666-666666666661';

async function authReq(
  url: string,
  opts: { method?: string; role: Role; sub: string; tenantId: string | null; email?: string; body?: unknown }
) {
  const token = await createSessionToken(
    {
      sub: opts.sub,
      tenantId: opts.tenantId,
      role: opts.role,
      email: opts.email || `${opts.role.toLowerCase()}@staging.invalid`,
      mustChangePassword: false,
    },
    '1h'
  );
  return {
    token,
    request: new Request(url, {
      method: opts.method || 'GET',
      headers: {
        cookie: `session_token=${token}`,
        Authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
    }),
  };
}

test('Live Redis: multi-instance session revocation & logout across isolated memory stores', { skip: !LIVE_STAGING }, async () => {
  const userId = `live-redis-user-${Date.now()}`;
  const { token, request } = await authReq('http://localhost:3000/api/auth/logout', {
    method: 'POST',
    role: Role.ADMIN,
    sub: userId,
    tenantId: SCHOOL_A,
  });

  // Instance A authenticates token
  const actorBefore = await authenticateRequest(request);
  assert.equal(actorBefore?.userId, userId);

  // Instance A logs out (revokes via real Redis)
  const logoutRes = await postLogout(request);
  assert.equal(logoutRes.status, 200);

  // Simulate Instance B with empty local memory store
  resetMemoryRevocationStore();
  const actorOnInstanceB = await authenticateRequest(
    new Request('http://localhost:3000/api/institution/students', {
      headers: { cookie: `session_token=${token}` },
    })
  );
  assert.equal(actorOnInstanceB, null, 'Instance B must reject token revoked by Instance A via Redis');

  // Fresh token issued strictly after revocation must succeed on Instance B
  await new Promise((r) => setTimeout(r, 25));
  const fresh = await authReq('http://localhost:3000/api/institution/students', {
    role: Role.ADMIN,
    sub: userId,
    tenantId: SCHOOL_A,
  });
  const actorAfter = await authenticateRequest(fresh.request);
  assert.equal(actorAfter?.userId, userId);
});

test('Live PostgreSQL: two-school data isolation across Admin and Student roles', { skip: !LIVE_STAGING }, async () => {
  // School A admin sees only School A students (STU-A-01, STU-A-02), never STU-B-01
  const adminAReq = await authReq('http://localhost:3000/api/institution/students', {
    role: Role.ADMIN,
    sub: ADMIN_A,
    tenantId: SCHOOL_A,
  });
  const resA = await getStudents(adminAReq.request);
  assert.equal(resA.status, 200);
  const jsonA = await resA.json();
  assert.equal(jsonA.success, true);
  const codesA = (jsonA.students || []).map((s: any) => s.student_code);
  assert.ok(codesA.includes('STU-A-01'));
  assert.equal(codesA.includes('STU-B-01'), false);

  // Student A1 requesting Student B1 examinations is blocked with 403
  const stuCross = await authReq(`http://localhost:3000/api/student/examinations?student_id=${STUDENT_B1}`, {
    role: Role.STUDENT,
    sub: STUDENT_A1,
    tenantId: SCHOOL_A,
  });
  const crossRes = await getStudentExaminations(stuCross.request);
  assert.equal(crossRes.status, 403);
});

test('Live PostgreSQL: soft-archive excludes from active GET, preserves historical marks, and restores notice', { skip: !LIVE_STAGING }, async () => {
  // 1. Create a synthetic notice, verify active GET, archive via DELETE, verify excluded, restore via PATCH, verify back!
  const title = `Staging Notice ${Date.now()}`;
  const createReq = await authReq('http://localhost:3000/api/institution/notices', {
    method: 'POST',
    role: Role.ADMIN,
    sub: ADMIN_A,
    tenantId: SCHOOL_A,
    body: { title, content: 'Synthetic notice body', target_audience: 'all', priority: 'normal' },
  });
  const createRes = await postNotices(createReq.request);
  assert.equal(createRes.status, 200);
  const created = await createRes.json();
  const noticeId = created.notice.id;

  const delReq = await authReq(`http://localhost:3000/api/institution/notices?id=${noticeId}`, {
    method: 'DELETE',
    role: Role.ADMIN,
    sub: ADMIN_A,
    tenantId: SCHOOL_A,
  });
  const delRes = await deleteNotices(delReq.request);
  assert.equal(delRes.status, 200);

  const activeListReq = await authReq('http://localhost:3000/api/institution/notices', {
    role: Role.ADMIN,
    sub: ADMIN_A,
    tenantId: SCHOOL_A,
  });
  const activeList = await (await getNotices(activeListReq.request)).json();
  assert.equal((activeList.notices || []).some((n: any) => n.id === noticeId), false);

  // Restore via PATCH
  const restoreReq = await authReq('http://localhost:3000/api/institution/notices', {
    method: 'PATCH',
    role: Role.ADMIN,
    sub: ADMIN_A,
    tenantId: SCHOOL_A,
    body: { id: noticeId, action: 'restore' },
  });
  const restoreRes = await patchNotices(restoreReq.request);
  assert.equal(restoreRes.status, 200);

  const restoredListReq = await authReq('http://localhost:3000/api/institution/notices', {
    role: Role.ADMIN,
    sub: ADMIN_A,
    tenantId: SCHOOL_A,
  });
  const restoredList = await (await getNotices(restoredListReq.request)).json();
  assert.equal((restoredList.notices || []).some((n: any) => n.id === noticeId), true);

  // 2. Archive synthetic examination & verify historical marks remain preserved in DB
  const examId = crypto.randomUUID();
  await query(
    `INSERT INTO institutional_examinations (id, institution_id, title, status) VALUES ($1, $2, $3, 'Published');`,
    [examId, SCHOOL_A, `Staging Exam ${Date.now()}`]
  );
  await query(
    `INSERT INTO institutional_exam_marks (institution_id, exam_id, student_id, student_name, student_code, class_grade, section, subject, marks_obtained, max_marks, percentage, grade, is_pass)
     VALUES ($1, $2, $3, 'Student A1', 'STU-A-01', 'Class 10', 'A', 'Mathematics', 91, 100, 91, 'A1', true);`,
    [SCHOOL_A, examId, STUDENT_A1]
  );

  const archExamReq = await authReq(`http://localhost:3000/api/institution/examinations?id=${examId}`, {
    method: 'DELETE',
    role: Role.ADMIN,
    sub: ADMIN_A,
    tenantId: SCHOOL_A,
  });
  const archExamRes = await deleteExaminations(archExamReq.request);
  assert.equal(archExamRes.status, 200);

  // Active examinations GET excludes archived exam
  const listExamsReq = await authReq('http://localhost:3000/api/institution/examinations', {
    role: Role.ADMIN,
    sub: ADMIN_A,
    tenantId: SCHOOL_A,
  });
  const listExamsJson = await (await getExaminations(listExamsReq.request)).json();
  assert.equal((listExamsJson.examinations || []).some((e: any) => e.id === examId), false);

  // Historical marks row is still intact in DB
  const preservedMarks = await query<{ count: string }>(
    `SELECT count(*)::text as count FROM institutional_exam_marks WHERE exam_id = $1 AND institution_id = $2;`,
    [examId, SCHOOL_A]
  );
  assert.equal(preservedMarks[0]?.count, '1');
});

test('Live PostgreSQL: Razorpay signed webhook credits student exactly once under concurrent retries', { skip: !LIVE_STAGING }, async () => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || 'staging_webhook_secret_test';
  process.env.RAZORPAY_WEBHOOK_SECRET = secret;

  const beforeRows = await query<{ fee_amount_paid: string }>(
    `SELECT COALESCE(fee_amount_paid, 0)::text as fee_amount_paid FROM institutional_students WHERE id = $1;`,
    [STUDENT_A1]
  );
  const initialPaid = Number(beforeRows[0]?.fee_amount_paid || 0);

  const paymentId = `pay_staging_${Date.now()}`;
  const payload = JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: paymentId,
          amount: 150000, // ₹1500.00
          method: 'upi',
          notes: {
            institution_id: SCHOOL_A,
            student_id: STUDENT_A1,
            student_code: 'STU-A-01',
            title: 'Staging Term Fee',
          },
        },
      },
    },
  });
  const signature = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  const sendWebhook = () =>
    razorpayWebhook(
      new Request('http://localhost:3000/api/webhooks/razorpay', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-razorpay-signature': signature,
        },
        body: payload,
      })
    );

  // Fire 3 concurrent duplicate deliveries
  const responses = await Promise.all([sendWebhook(), sendWebhook(), sendWebhook()]);
  for (const r of responses) {
    assert.equal(r.status, 200);
  }

  const afterRows = await query<{ fee_amount_paid: string }>(
    `SELECT COALESCE(fee_amount_paid, 0)::text as fee_amount_paid FROM institutional_students WHERE id = $1;`,
    [STUDENT_A1]
  );
  assert.equal(Number(afterRows[0]?.fee_amount_paid || 0), initialPaid + 1500);

  const receiptRows = await query<{ count: string }>(
    `SELECT count(*)::text as count FROM institutional_fee_receipts WHERE transaction_id = $1;`,
    [paymentId]
  );
  assert.equal(receiptRows[0]?.count, '1');

  // Mismatched amount webhook replay acknowledges 200 'Already recorded' without double crediting,
  // while recordInstitutionalPayment rejects mismatched amount replays with 409 Conflict
  const mismatchPayload = JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: paymentId,
          amount: 250000,
          method: 'upi',
          notes: {
            institution_id: SCHOOL_A,
            student_id: STUDENT_A1,
            student_code: 'STU-A-01',
          },
        },
      },
    },
  });
  const mismatchSig = crypto.createHmac('sha256', secret).update(mismatchPayload).digest('hex');
  const mismatchRes = await razorpayWebhook(
    new Request('http://localhost:3000/api/webhooks/razorpay', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-razorpay-signature': mismatchSig },
      body: mismatchPayload,
    })
  );
  assert.equal(mismatchRes.status, 200);
  const mismatchJson = await mismatchRes.json();
  assert.equal(mismatchJson.note, 'Already recorded');

  const afterReplayRows = await query<{ fee_amount_paid: string }>(
    `SELECT COALESCE(fee_amount_paid, 0)::text as fee_amount_paid FROM institutional_students WHERE id = $1;`,
    [STUDENT_A1]
  );
  assert.equal(Number(afterReplayRows[0]?.fee_amount_paid || 0), initialPaid + 1500);

  const { recordInstitutionalPayment } = await import('@/services/fee-engine.service');
  await assert.rejects(
    () =>
      recordInstitutionalPayment({
        tenantId: SCHOOL_A,
        studentId: STUDENT_A1,
        amount: 2500,
        paymentMode: 'Razorpay UPI',
        transactionId: paymentId,
      }),
    (err: any) => err?.status === 409
  );

  // Billing verification rejects unconfigured/zero server amount even if client injects amount
  await query(`UPDATE institutions SET per_student_fee = 0, base_fee = 0 WHERE id = $1;`, [SCHOOL_A]);
  try {
    const orderId = 'order_test_zero_123';
    const rzpPaymentId = 'pay_test_zero_123';
    const rzpSecret = process.env.RAZORPAY_KEY_SECRET || 'staging_rzp_secret';
    process.env.RAZORPAY_KEY_SECRET = rzpSecret;
    const sig = crypto.createHmac('sha256', rzpSecret).update(`${orderId}|${rzpPaymentId}`).digest('hex');

    const billingReq = await authReq('http://localhost:3000/api/institution/billing/verify-payment', {
      method: 'POST',
      role: Role.ADMIN,
      sub: ADMIN_A,
      tenantId: SCHOOL_A,
      body: {
        institution_id: SCHOOL_A,
        razorpay_order_id: orderId,
        razorpay_payment_id: rzpPaymentId,
        razorpay_signature: sig,
        amount: 99999,
      },
    });
    const billingRes = await postBillingVerify(billingReq.request);
    assert.equal(billingRes.status, 400);
  } finally {
    await query(`UPDATE institutions SET per_student_fee = 100, base_fee = 1000 WHERE id = $1;`, [SCHOOL_A]);
  }
});

test('Live PostgreSQL: normal sign-in, invalid OTP reset rejection, and all 6 roles boundaries', { skip: !LIVE_STAGING }, async () => {
  // 1. Seed bcrypt password on Teacher A and verify login succeeds (200/requiresOtp) while wrong password fails (401)
  const testPw = 'ValidStagingPass!9';
  const hash = await bcrypt.hash(testPw, 10);
  await query(
    `UPDATE institutional_staff SET account_access = $1::jsonb WHERE id = '33333333-3333-4333-8333-333333333332';`,
    [JSON.stringify({ password_hash: hash })]
  );

  const badLogin = await postLogin(
    new Request('http://localhost:3000/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'teacher-a@staging.invalid', password: 'WrongPassword!1' }),
    })
  );
  assert.equal(badLogin.status, 401);

  const okLogin = await postLogin(
    new Request('http://localhost:3000/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'teacher-a@staging.invalid', password: testPw }),
    })
  );
  assert.equal(okLogin.status, 200);

  // Invalid OTP reset attempt returns 400
  const badReset = await postResetPassword(
    new Request('http://localhost:3000/api/auth/reset-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'teacher-a@staging.invalid',
        otp: '000000',
        newPassword: 'NewValidPassword!9',
        confirmPassword: 'NewValidPassword!9',
      }),
    })
  );
  assert.equal(badReset.status, 400);

  // Accountant allowed on /api/institution/fees & /payroll for School A, blocked from /students and /institutions
  const acctFees = await authReq('http://localhost:3000/api/institution/fees', {
    role: Role.ACCOUNTANT,
    sub: '33333333-3333-4333-8333-333333333331',
    tenantId: SCHOOL_A,
  });
  assert.equal((await getFees(acctFees.request)).status, 200);
  assert.equal((await getPayroll((await authReq('http://localhost:3000/api/institution/payroll', { role: Role.ACCOUNTANT, sub: '33333333-3333-4333-8333-333333333331', tenantId: SCHOOL_A })).request)).status, 200);
  assert.equal((await getStudents((await authReq('http://localhost:3000/api/institution/students', { role: Role.ACCOUNTANT, sub: '33333333-3333-4333-8333-333333333331', tenantId: SCHOOL_A })).request)).status, 403);
  assert.equal((await getInstitutions((await authReq('http://localhost:3000/api/institutions', { role: Role.ACCOUNTANT, sub: '33333333-3333-4333-8333-333333333331', tenantId: SCHOOL_A })).request)).status, 403);

  // Teacher allowed on own /api/teacher/dashboard, blocked on /api/institution/fees
  const teacherDash = await authReq('http://localhost:3000/api/teacher/dashboard', {
    role: Role.TEACHER,
    sub: '33333333-3333-4333-8333-333333333332',
    tenantId: SCHOOL_A,
  });
  assert.equal((await getTeacherDashboard(teacherDash.request)).status, 200);
  assert.equal((await getFees((await authReq('http://localhost:3000/api/institution/fees', { role: Role.TEACHER, sub: '33333333-3333-4333-8333-333333333332', tenantId: SCHOOL_A })).request)).status, 403);

  // Super Admin allowed on /api/institutions
  const superReq = await authReq('http://localhost:3000/api/institutions', {
    role: Role.SUPER_ADMIN,
    sub: '00000000-0000-4000-8000-000000000001',
    tenantId: null,
    email: 'qa-superadmin@staging.invalid',
  });
  assert.equal((await getInstitutions(superReq.request)).status, 200);
});

test('Live Redis & PostgreSQL: distributed AI confirmation nonce replay rejection & institution archive/restore', { skip: !LIVE_STAGING }, async () => {
  const {
    issueAiConfirmationToken,
    resetUsedConfirmationNonces,
    checkAiActionAuthorizationDistributed,
  } = await import('@/lib/ai/assistant-security');
  const {
    DELETE: archiveInstitution,
    PATCH: restoreInstitution,
  } = await import('@/app/api/institutions/[id]/route');

  const actionParams = { notice_id: '77777777-7777-4777-8777-777777777777', title: 'Exam Notice' };
  const token = issueAiConfirmationToken({
    userId: ADMIN_A,
    tenantId: SCHOOL_A,
    actionName: 'delete_notice',
    params: actionParams,
  });

  // Instance A consumes confirmation token
  const firstUse = await checkAiActionAuthorizationDistributed({
    role: 'institution_admin',
    userId: ADMIN_A,
    actionName: 'delete_notice',
    actionParams,
    callerInstId: SCHOOL_A,
    confirmationToken: token,
  });
  assert.equal(firstUse.allowed, true);

  // Clear local process memory store to simulate Instance B — Redis NX key must block replay
  resetUsedConfirmationNonces();
  const secondUseOnInstanceB = await checkAiActionAuthorizationDistributed({
    role: 'institution_admin',
    userId: ADMIN_A,
    actionName: 'delete_notice',
    actionParams,
    callerInstId: SCHOOL_A,
    confirmationToken: token,
  });
  assert.equal(secondUseOnInstanceB.allowed, false);
  if (!secondUseOnInstanceB.allowed) {
    assert.equal(secondUseOnInstanceB.code, 'INVALID_CONFIRMATION');
  }

  // Archive School B via DELETE /api/institutions/[id] and confirm historical student STU-B-01 survives, then restore
  const delReq = await authReq(`http://localhost:3000/api/institutions/${SCHOOL_B}`, {
    method: 'DELETE',
    role: Role.SUPER_ADMIN,
    sub: '00000000-0000-4000-8000-000000000001',
    tenantId: null,
    email: 'qa-superadmin@staging.invalid',
  });
  try {
    const delRes = await archiveInstitution(delReq.request, { params: Promise.resolve({ id: SCHOOL_B }) });
    assert.equal(delRes.status, 200);
    const delJson = await delRes.json();
    assert.equal(delJson.archived, true);

    const bStudents = await query<{ count: string }>(
      `SELECT count(*)::text as count FROM institutional_students WHERE institution_id = $1;`,
      [SCHOOL_B]
    );
    assert.ok(Number(bStudents[0]?.count || 0) >= 1, 'Archived school students must remain preserved');
  } finally {
    const resReq = await authReq(`http://localhost:3000/api/institutions/${SCHOOL_B}`, {
      method: 'PATCH',
      role: Role.SUPER_ADMIN,
      sub: '00000000-0000-4000-8000-000000000001',
      tenantId: null,
      email: 'qa-superadmin@staging.invalid',
      body: { action: 'restore' },
    });
    const resRes = await restoreInstitution(resReq.request, { params: Promise.resolve({ id: SCHOOL_B }) });
    assert.equal(resRes.status, 200);
  }
});

after(async () => {
  if (!LIVE_STAGING) return;
  try {
    await getDbPool().end();
  } catch {}
  try {
    redis?.disconnect();
  } catch {}
});
