'use client';

import React, { useState, useEffect, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, KeyRound, ArrowLeft, CheckCircle2, AlertCircle, Loader2, ShieldAlert, X } from 'lucide-react';
import {
  forgotPasswordAction,
  verifyOtpAndResetAction,
  resendPasswordResetOtpAction,
} from '@/actions/auth';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<'REQUEST' | 'VERIFY' | 'SUCCESS'>('REQUEST');

  // Form State
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Status & Cooldown State
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [isPending, startTransition] = useTransition();

  // Cooldown countdown timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // Step 1: Request OTP
  const handleRequestOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    startTransition(async () => {
      const res = await forgotPasswordAction({ email });
      if (!res.success && res.error) {
        setErrorMsg(res.error);
        if (res.cooldownSeconds) setCooldown(res.cooldownSeconds);
      } else {
        setSuccessMsg(res.message);
        setCooldown(res.cooldownSeconds || 60);
        setStep('VERIFY');
      }
    });
  };

  // Resend OTP with Cooldown
  const handleResendOtp = () => {
    if (cooldown > 0 || isPending) return;
    setErrorMsg(null);

    startTransition(async () => {
      const res = await resendPasswordResetOtpAction({ email });
      if (!res.success && res.error) {
        setErrorMsg(res.error);
        if (res.cooldownSeconds) setCooldown(res.cooldownSeconds);
      } else {
        setSuccessMsg('A new verification code has been dispatched to your email.');
        setCooldown(res.cooldownSeconds || 60);
      }
    });
  };

  // Step 2: Verify OTP and Reset
  const handleResetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    startTransition(async () => {
      const res = await verifyOtpAndResetAction({
        email,
        otp,
        newPassword,
        confirmPassword,
      });

      if (!res.success) {
        setErrorMsg(res.error || 'Failed to reset password. Please check your code.');
      } else {
        setSuccessMsg(res.message || 'Password reset successful!');
        setStep('SUCCESS');
      }
    });
  };

  return (
    <div className="min-h-screen bg-brand-subtle flex flex-col justify-center items-center p-4 sm:p-8">
      <div className="w-full max-w-md">
        {/* Header / Brand */}
        <div className="text-center mb-6">
          <div className="inline-flex w-12 h-12 rounded-xl bg-brand-primary text-white items-center justify-center font-bold text-xl shadow-md mb-3">
            S
          </div>
          <h1 className="text-display text-brand-dark">Account Recovery</h1>
          <p className="text-body-primary text-brand-muted mt-1">
            {step === 'REQUEST' && 'Enter your institutional email to receive a verification code.'}
            {step === 'VERIFY' && 'Enter the 6-digit verification code and set your new password.'}
            {step === 'SUCCESS' && 'Your password has been securely updated.'}
          </p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-xl border border-brand-border p-6 sm:p-8 shadow-card">
          {step !== 'VERIFY' && errorMsg && (
            <div className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-red-700 text-caption font-medium">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {step !== 'VERIFY' && successMsg && step !== 'SUCCESS' && (
            <div className="mb-5 p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-2.5 text-emerald-800 text-caption font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* STEP 1: REQUEST OTP */}
          {step !== 'SUCCESS' && (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label htmlFor="email" className="block text-caption font-semibold text-brand-dark mb-1.5">
                  Email Address <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. user@school.edu.in"
                    className="w-full bg-white text-body-primary py-2.5 pl-3.5 pr-10 rounded-lg border border-brand-border focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 outline-none transition-all"
                  />
                  <Mail className="w-4 h-4 text-brand-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <button
                type="submit"
                disabled={isPending}
                className="w-full mt-2 py-2.5 px-4 bg-brand-primary text-white rounded-lg text-body-primary font-semibold hover:bg-brand-hover focus:ring-2 focus:ring-brand-primary/30 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                Send Verification Code
              </button>
            </form>
          )}

          {/* STEP 2: VERIFY OTP & SET PASSWORD */}
          {/* STEP 2: CENTERED MINIMAL VERIFY OTP & RESET PASSWORD MODAL */}
          {step === 'VERIFY' && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
              role="dialog"
              aria-modal="true"
              aria-labelledby="reset-otp-title"
            >
              <div className="w-full max-w-sm bg-white border border-slate-300 rounded-md shadow-2xl p-6 text-slate-900 relative">
                <button
                  type="button"
                  onClick={() => {
                    setStep('REQUEST');
                    setOtp('');
                    setNewPassword('');
                    setConfirmPassword('');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  aria-label="Cancel password reset and close"
                  title="Cancel reset"
                  className="absolute top-3.5 right-3.5 p-1 text-slate-500 hover:text-slate-900 border border-transparent hover:border-slate-300 rounded cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>

                <h2 id="reset-otp-title" className="text-lg font-bold text-slate-900 pr-6">
                  Password Reset Verification
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Enter the 6-digit OTP sent to{' '}
                  <span className="font-semibold text-slate-900">{email || 'your email'}</span>.
                </p>

                {errorMsg && (
                  <div
                    role="alert"
                    className="mt-4 p-2.5 rounded border border-red-300 bg-red-50 text-red-700 text-xs flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {successMsg && !errorMsg && (
                  <div className="mt-4 p-2.5 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{successMsg}</span>
                  </div>
                )}

                <form onSubmit={handleResetPassword} className="mt-4 space-y-3.5">
                  <div>
                    <label htmlFor="otp" className="block text-xs font-semibold text-slate-700 mb-1">
                      6-Digit OTP Code
                    </label>
                    <input
                      id="otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      maxLength={6}
                      autoFocus
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                      placeholder="000000"
                      className="w-full h-11 px-3 text-center tracking-[8px] font-mono text-xl font-bold rounded border border-slate-300 bg-white text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1.5">
                      <span>Didn&apos;t receive the code?</span>
                      {cooldown > 0 ? (
                        <span className="font-medium text-slate-500">Resend in {cooldown}s</span>
                      ) : (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={handleResendOtp}
                          className="font-semibold text-slate-900 hover:underline cursor-pointer disabled:opacity-50"
                        >
                          Resend Code
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="newPassword" className="block text-xs font-semibold text-slate-700 mb-1">
                      New Password
                    </label>
                    <div className="relative">
                      <input
                        id="newPassword"
                        type="password"
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Min. 8 chars (upper, number, symbol)"
                        className="w-full h-10 pl-3 pr-9 text-sm rounded border border-slate-300 bg-white text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                      <KeyRound className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="confirmPassword" className="block text-xs font-semibold text-slate-700 mb-1">
                      Confirm New Password
                    </label>
                    <div className="relative">
                      <input
                        id="confirmPassword"
                        type="password"
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full h-10 pl-3 pr-9 text-sm rounded border border-slate-300 bg-white text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                      <KeyRound className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isPending || otp.length !== 6}
                    className="w-full h-10 rounded bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Verify &amp; Reset Password</span>
                  </button>

                  <p className="text-[11px] text-slate-500 text-center">
                    Code expires in 10 minutes. Click &times; above to cancel.
                  </p>
                </form>
              </div>
            </div>
          )}

          {/* STEP 3: SUCCESS */}
          {step === 'SUCCESS' && (
            <div className="text-center py-4 space-y-4">
              <div className="w-14 h-14 bg-emerald-100 rounded-full flex items-center justify-center mx-auto text-emerald-600">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-section-header text-brand-dark">Password Updated</h2>
              <p className="text-body-primary text-brand-muted">
                You can now log in using your newly configured credentials.
              </p>
              <Link
                href="/login"
                className="inline-flex w-full py-2.5 px-4 bg-brand-primary text-white rounded-lg text-body-primary font-semibold hover:bg-brand-hover justify-center transition-colors mt-2"
              >
                Return to Sign In
              </Link>
            </div>
          )}
        </div>

        {/* Back to Login Link */}
        {step !== 'SUCCESS' && (
          <div className="text-center mt-6">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 text-caption font-semibold text-brand-primary hover:underline"
            >
              <ArrowLeft className="w-4 h-4" />
              Return to Sign In
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
