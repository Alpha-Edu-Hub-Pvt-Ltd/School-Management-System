import test from 'node:test';
import assert from 'node:assert/strict';

import {
  TIMETABLE_DAYS,
  TIMETABLE_PERIODS,
  DEFAULT_GRADE_CURRICULUM,
} from '../../insititutional-stuct/src/lib/timetableGenerator';
import {
  isValidUUID,
  extractCookieValue,
} from '../../insititutional-stuct/src/lib/tenant';
import {
  getHttpErrorStatus,
  DatabaseUnavailableError,
} from '../../insititutional-stuct/src/lib/db';
import {
  CreateFeeTermSchema,
  CollectFeePaymentSchema,
  GenerateQuarterlyInvoicesSchema,
} from '@/lib/validations/fee-term';
import { ConversationService } from '@/ai/services/conversation.service';

test('isValidUUID accepts RFC-4122 UUIDs and rejects malformed values', () => {
  assert.equal(isValidUUID('11111111-1111-4111-8111-111111111111'), true);
  assert.equal(isValidUUID('  550E8400-E29B-41D4-A716-446655440000  '), true);
  assert.equal(isValidUUID(''), false);
  assert.equal(isValidUUID('not-a-uuid'), false);
  assert.equal(isValidUUID('11111111-1111-9111-8111-111111111111'), false);
  assert.equal(isValidUUID(null), false);
  assert.equal(isValidUUID(12345), false);
});

test('extractCookieValue parses encoded and prefixed cookies safely', () => {
  const header = 'theme=light; alpha_session=tok%2E123%3D; other=val';
  assert.equal(extractCookieValue(header, 'alpha_session'), 'tok.123=');
  assert.equal(extractCookieValue(header, 'theme'), 'light');
  assert.equal(extractCookieValue(header, 'missing'), null);
  assert.equal(extractCookieValue(null, 'theme'), null);
  assert.equal(extractCookieValue('a.b=hello%20world', 'a.b'), 'hello world');
});

test('Timetable schedule constants and default grade curriculum fit weekly slot capacity', () => {
  assert.equal(TIMETABLE_DAYS.length, 5);
  assert.equal(TIMETABLE_PERIODS.length, 6);
  const weeklyCapacity = TIMETABLE_DAYS.length * TIMETABLE_PERIODS.length;
  assert.equal(weeklyCapacity, 30);

  for (let i = 0; i < TIMETABLE_PERIODS.length; i++) {
    assert.equal(TIMETABLE_PERIODS[i].number, i + 1);
  }

  for (const [grade, rules] of Object.entries(DEFAULT_GRADE_CURRICULUM)) {
    const sum = rules.reduce((acc, r) => acc + r.periodsPerWeek, 0);
    assert.equal(
      sum,
      weeklyCapacity,
      `Grade ${grade} curriculum period sum (${sum}) must equal ${weeklyCapacity}`
    );
  }
});

test('Fee term and payment Zod schemas validate strict financial inputs', () => {
  const uuid = '11111111-1111-4111-8111-111111111111';

  const validTerm = CreateFeeTermSchema.safeParse({
    academicYearId: uuid,
    name: 'Quarter 1',
    termNumber: 1,
    startDate: '2026-04-01',
    endDate: '2026-06-30',
    dueDate: '2026-04-15',
  });
  assert.equal(validTerm.success, true);

  const badDateTerm = CreateFeeTermSchema.safeParse({
    academicYearId: uuid,
    name: 'Quarter 1',
    termNumber: 1,
    startDate: '01/04/2026',
    endDate: '2026-06-30',
    dueDate: '2026-04-15',
  });
  assert.equal(badDateTerm.success, false);

  const extraKeyPayment = CollectFeePaymentSchema.safeParse({
    feeInvoiceId: uuid,
    amount: 5000,
    paymentMethod: 'RAZORPAY_UPI',
    unexpectedField: 'attack',
  });
  assert.equal(extraKeyPayment.success, false);

  const negativePayment = CollectFeePaymentSchema.safeParse({
    feeInvoiceId: uuid,
    amount: -10,
    paymentMethod: 'CASH',
  });
  assert.equal(negativePayment.success, false);

  const validGenerate = GenerateQuarterlyInvoicesSchema.safeParse({
    academicYearId: uuid,
    classGradeId: uuid,
    feeTermId: uuid,
  });
  assert.equal(validGenerate.success, true);
});

test('ConversationService.generateTitleFromPrompt normalizes and truncates cleanly', () => {
  assert.equal(ConversationService.generateTitleFromPrompt('   \n\t  '), 'New Chat');
  assert.equal(
    ConversationService.generateTitleFromPrompt('  Show   today   attendance  '),
    'Show today attendance'
  );
  const exact40 = '1234567890123456789012345678901234567890';
  assert.equal(ConversationService.generateTitleFromPrompt(exact40), exact40);
  const longPrompt = 'Generate the fee collection summary across Grade 10 sections';
  const truncated = ConversationService.generateTitleFromPrompt(longPrompt);
  assert.equal(truncated.length, 40);
  assert.equal(truncated.endsWith('...'), true);
});

test('getHttpErrorStatus distinguishes SyntaxError (400), DB outage (503), and unexpected (500)', () => {
  assert.equal(getHttpErrorStatus(new SyntaxError('Unexpected end of JSON input')), 400);
  assert.equal(getHttpErrorStatus(new DatabaseUnavailableError('Pool closed')), 503);
  assert.equal(getHttpErrorStatus(new Error('Unexpected application failure')), 500);
});
