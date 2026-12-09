import test from 'node:test';
import assert from 'node:assert/strict';
import { VerifyLoginOtpSchema, VerifyOtpSchema, ResetPasswordSchema } from '@/lib/validations/auth';

test('all OTP inputs accept exactly six ASCII digits', () => {
  for (const otp of ['123456', 'abc123', '12345', '1234567', '１２３４５６']) {
    const expected = otp === '123456';
    const email = 'test@example.invalid';
    const password = 'Replacement!23';
    assert.equal(VerifyLoginOtpSchema.safeParse({ challengeId: 'one', otp }).success, expected);
    assert.equal(VerifyOtpSchema.safeParse({ email, otp }).success, expected);
    assert.equal(ResetPasswordSchema.safeParse({ email, otp, newPassword: password, confirmPassword: password }).success, expected);
  }
});
