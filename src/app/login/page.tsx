'use client';

import React, { useState, useTransition, useCallback, useEffect } from 'react';
import TurnstileWidget from '@/components/security/TurnstileWidget';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  CheckCircle2,
  ShieldCheck,
  ArrowRight,
  Smartphone,
} from 'lucide-react';

const Phone3D = dynamic(() => import('@/components/login/Phone3D'), {
  ssr: false,
  loading: () => (
    <div className="w-[300px] sm:w-[320px] h-[640px] rounded-[50px] bg-slate-100/70 border border-slate-200/80 animate-pulse flex flex-col items-center justify-center p-6 shadow-inner">
      <div className="w-12 h-12 rounded-2xl bg-blue-100/60 flex items-center justify-center text-blue-600 font-bold mb-4">
        α
      </div>
      <div className="h-4 w-32 bg-slate-200/80 rounded-full mb-2" />
      <div className="h-3 w-20 bg-slate-200/60 rounded-full" />
    </div>
  ),
});

export default function LoginPage() {
  const router = useRouter();

  // Search Param Handlers (Read client-side without Next.js Suspense de-optimization)
  const [redirectParam, setRedirectParam] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isStudentAppOnly, setIsStudentAppOnly] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const redirect = params.get('redirect');
      const error = params.get('error');
      const studentApp = params.get('studentApp');
      if (redirect) setRedirectParam(redirect);
      if (error) setErrorMessage(decodeURIComponent(error));
      if (studentApp === '1') setIsStudentAppOnly(true);
    }
  }, []);

  // Step 1: Credentials
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  // Step 2: 2FA State (For Admin / Teacher role sessions)
  const [is2FaStep, setIs2FaStep] = useState(false);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [emailHint, setEmailHint] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [userRole, setUserRole] = useState<string | null>(null);

  // Google Login State for Super Admin (disabled for customers until staging OAuth verification completes)
  const isGoogleLoginEnabled = process.env.NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH === 'true';
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleSuperAdminGoogleLogin = async () => {
    if (!isGoogleLoginEnabled) {
      setErrorMessage('Google OAuth sign-in is temporarily disabled pending verification.');
      return;
    }
    try {
      setIsGoogleLoading(true);
      setErrorMessage(null);
      const { signInWithGoogleSupabase } = await import('@/lib/supabase');
      await signInWithGoogleSupabase('/new-superadmin');
    } catch (err: any) {
      console.error('Super Admin Google login error:', err);
      setErrorMessage(err.message || 'Failed to initiate Google sign-in. Please try again.');
      setIsGoogleLoading(false);
    }
  };

  // Navigation handler for Back button
  const handleGoBack = useCallback(
    (e?: React.MouseEvent) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      if (typeof window !== 'undefined' && window.history.length > 1) {
        router.back();
      } else {
        router.push('/');
      }
    },
    [router]
  );

  const navigateTo = useCallback((target: string) => {
    window.location.href = target;
  }, []);

  const executeLogin = (emailToUse: string, passwordToUse: string) => {
    setErrorMessage(null);
    setIsStudentAppOnly(false);
    setUserId(emailToUse);
    setPassword(passwordToUse);

    startTransition(async () => {
      try {
        const response = await fetch('/api/auth/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-client-platform': 'web',
          },
          body: JSON.stringify({
            email: emailToUse.trim(),
            password: passwordToUse.trim(),
            turnstileToken: turnstileToken || undefined,
          }),
        });

        const result = await response.json();

        if (response.ok && result.success && result.redirectUrl) {
          navigateTo(redirectParam || result.redirectUrl);
        } else if (result.requiresOtp && result.challengeId) {
          setChallengeId(result.challengeId);
          setEmailHint(result.emailHint || null);
          setUserRole(result.role || null);
          setIs2FaStep(true);
        } else if (result.code === 'STUDENT_APP_ONLY') {
          setIsStudentAppOnly(true);
          setErrorMessage(null);
        } else {
          setTurnstileToken('');
          setTurnstileResetKey((k) => k + 1);
          setErrorMessage(result.error || 'Authentication failed. Please check your credentials.');
        }
      } catch {
        setErrorMessage('Unable to reach server. Please check your network connection.');
      }
    });
  };

  const handleCredentialsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!userId.trim()) {
      setErrorMessage('Please enter your email address or admission ID.');
      return;
    }

    if (!password.trim()) {
      setErrorMessage('Please enter your password.');
      return;
    }

    executeLogin(userId, password);
  };

  const handleOtpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!challengeId) {
      setErrorMessage('Session expired. Please sign in again.');
      setIs2FaStep(false);
      return;
    }

    if (!otpCode.trim() || otpCode.trim().length !== 6) {
      setErrorMessage('Please enter the 6-digit verification code.');
      return;
    }

    startTransition(async () => {
      try {
        const { verifyLoginOtpAction } = await import('@/actions/auth');
        const result = await verifyLoginOtpAction({
          challengeId,
          otp: otpCode.trim(),
        });

        if (result.success && result.redirectUrl) {
          navigateTo(redirectParam || result.redirectUrl);
        } else {
          setErrorMessage(result.error || 'Invalid or expired OTP code.');
        }
      } catch {
        setErrorMessage('A network error occurred during verification.');
      }
    });
  };

  return (
    <main
      id="main-content"
      role="main"
      className="min-h-screen w-full flex flex-col lg:flex-row bg-[#F8FAFC] relative"
    >
      {/* ════════════════════════════════════════════════════════════
          LEFT PANEL — 3D INTERACTIVE PHONE ON STUDIO GRID BACKDROP
      ════════════════════════════════════════════════════════════ */}
      <section
        className="relative hidden lg:flex lg:w-[50%] xl:w-[52%] min-h-screen bg-[#F8FAFC] login-grid-pattern items-center justify-center overflow-hidden border-r border-slate-200/80"
        aria-label="Alpha Edu Hub 3D Interactive Showcase"
      >
        {/* Back Pill Button */}
        <button
          type="button"
          onClick={handleGoBack}
          className="absolute top-7 left-7 z-30 inline-flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-full bg-white/95 hover:bg-white text-slate-700 hover:text-blue-700 text-xs sm:text-sm font-semibold shadow-xs hover:shadow-md border border-slate-200/90 backdrop-blur-sm transition-all duration-200 cursor-pointer group"
          title="Go back"
          aria-label="Go back"
        >
          <ArrowLeft className="w-4 h-4 text-slate-600 group-hover:text-blue-700 group-hover:-translate-x-0.5 transition-all" />
          <span>Back</span>
        </button>

        {/* 3D Phone with Alpha Edu Hub Student Dashboard Render */}
        <div className="w-full max-w-[480px] h-[720px] flex items-center justify-center pointer-events-auto">
          <Phone3D />
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════
          RIGHT PANEL — VIBRANT, MODERN, HIGH-CONTRAST LOGIN FORM
      ════════════════════════════════════════════════════════════ */}
      <section className="flex-1 flex flex-col justify-center px-6 sm:px-12 md:px-16 lg:px-14 xl:px-20 pt-20 pb-12 sm:py-16 bg-white overflow-y-auto relative min-h-screen">
        {/* Mobile-only Back Button with 44px hit target */}
        <button
          type="button"
          onClick={handleGoBack}
          className="lg:hidden absolute top-6 left-6 z-30 inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-full bg-white text-slate-700 hover:text-blue-700 text-xs sm:text-sm font-semibold shadow-xs hover:shadow-md border border-slate-200/90 transition-all cursor-pointer group touch-manipulation"
          title="Go back"
          aria-label="Go back"
        >
          <ArrowLeft className="w-4 h-4 text-slate-600 group-hover:text-blue-700 group-hover:-translate-x-0.5 transition-transform" />
          <span>Back</span>
        </button>

        {/* Ambient Subtle Accent Blur */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-br from-blue-100/40 via-sky-100/20 to-transparent rounded-full blur-3xl pointer-events-none" />

        <div className="w-full max-w-[420px] mx-auto relative z-10">
          {!is2FaStep ? (
            /* ────────────────────────────────────────────────────────
               STEP 1: CREDENTIALS (STUDENT, TEACHER, ADMIN)
            ──────────────────────────────────────────────────────── */
            <div key="credentials-step" className="w-full">
              {/* Header Title with High-Contrast Institutional Badge */}
              <div className="mb-8">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200/90 text-blue-700 text-[11.5px] font-bold mb-3.5 shadow-2xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />
                  <span>Institutional Portal</span>
                </div>
                <h1 className="text-3xl sm:text-[35px] font-extrabold text-slate-900 tracking-tight leading-tight">
                  Login to{' '}
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 via-sky-600 to-blue-700">
                    Alpha Edu Hub.
                  </span>
                </h1>
                <p className="text-sm text-slate-600 mt-2 font-medium leading-relaxed">
                  Welcome back! Please enter your institutional credentials to access your dashboard.
                </p>
              </div>

              {/* Student App-Only Prompt */}
              {isStudentAppOnly && (
                <div
                  role="status"
                  className="mb-5 p-4 rounded-2xl bg-sky-50 border border-sky-200 flex items-start gap-3 text-sky-950"
                >
                  <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div className="space-y-1 text-xs sm:text-[13px]">
                    <p className="font-bold text-slate-900">Use the Mobile App for Student Dashboard</p>
                    <p className="text-slate-700 leading-relaxed">
                      Student login is exclusively available on the <strong>Alpha Edu Hub (stu-Teach)</strong> mobile app. Please open the mobile app and sign in with your student credentials to access your timetable, homework, attendance, and results.
                    </p>
                  </div>
                </div>
              )}

              {/* Error Alert Box */}
              {errorMessage && (
                <div
                  role="alert"
                  className="mb-5 p-3.5 rounded-2xl bg-red-50 border border-red-200/80 flex items-start gap-2.5 text-red-700 text-xs sm:text-sm"
                >
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                  <span className="leading-snug font-medium">{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleCredentialsSubmit} className="space-y-4">
                {/* Field 1: Email Address Input */}
                <div>
                  <label htmlFor="email-input" className="sr-only">
                    Email address or Admission ID
                  </label>
                  <div className="relative group">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-[18px] text-slate-500 group-focus-within:text-blue-700 transition-colors z-10">
                      <Mail className="w-[18px] h-[18px]" strokeWidth={1.8} />
                    </div>
                    <input
                      id="email-input"
                      type="text"
                      inputMode="text"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      autoComplete="username"
                      value={userId}
                      onChange={(e) => {
                        setUserId(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Email address or Admission ID"
                      className="w-full h-[52px] pl-12 pr-4 rounded-full border border-slate-300/80 bg-slate-50/60 hover:bg-white focus:bg-white text-sm sm:text-[14.5px] text-slate-900 placeholder-slate-500 font-medium transition-all shadow-2xs hover:border-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-100/80 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Field 2: Password Input */}
                <div>
                  <label htmlFor="password-input" className="sr-only">
                    Password
                  </label>
                  <div className="relative group">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-[18px] text-slate-500 group-focus-within:text-blue-700 transition-colors z-10">
                      <Lock className="w-[18px] h-[18px]" strokeWidth={1.8} />
                    </div>
                    <input
                      id="password-input"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Password"
                      className="w-full h-[52px] pl-12 pr-12 rounded-full border border-slate-300/80 bg-slate-50/60 hover:bg-white focus:bg-white text-sm sm:text-[14.5px] text-slate-900 placeholder-slate-500 font-medium transition-all shadow-2xs hover:border-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-100/80 focus:outline-none"
                    />
                    <div className="absolute inset-y-0 right-0 flex items-center pr-3.5 z-10">
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="p-2 rounded-full text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? (
                          <Eye className="w-4 h-4" strokeWidth={1.8} />
                        ) : (
                          <EyeOff className="w-4 h-4" strokeWidth={1.8} />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Forgotten Password Link with High Contrast */}
                  <div className="flex justify-end mt-2 pr-1">
                    <Link
                      href="/login/forgot-password"
                      className="text-xs sm:text-[13px] text-slate-600 hover:text-blue-700 font-semibold transition-colors"
                    >
                      Forgotten password?
                    </Link>
                  </div>
                </div>

                {/* Cloudflare Turnstile Bot Check */}
                <TurnstileWidget
                  onVerify={setTurnstileToken}
                  onExpire={() => setTurnstileToken('')}
                  resetKey={turnstileResetKey}
                  theme="light"
                  className="flex justify-center"
                />

                {/* Primary Log In Button (High-contrast, accessible) */}
                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full h-[52px] rounded-full text-white text-base font-bold transition-all shadow-lg shadow-blue-500/25 hover:shadow-xl hover:shadow-blue-500/35 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed bg-gradient-to-r from-blue-600 via-sky-600 to-blue-700 bg-[length:200%_auto] hover:bg-right"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Logging in...</span>
                    </>
                  ) : (
                    <>
                      <span>Log In</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                {/* Sign up Row */}
                <div className="text-center pt-5 space-y-2.5">
                  <p className="text-xs sm:text-sm text-slate-600 font-medium">
                    Don&apos;t have an institutional account?{' '}
                    <Link
                      href="/register/institution"
                      className="font-bold text-blue-700 hover:text-blue-800 hover:underline transition-colors"
                    >
                      Sign up
                    </Link>
                  </p>

                  {isGoogleLoginEnabled ? (
                    <div className="flex items-center justify-center gap-2 pt-0.5">
                      <span className="text-xs text-slate-600 font-medium">Super admin?</span>
                      <button
                        type="button"
                        onClick={handleSuperAdminGoogleLogin}
                        disabled={isGoogleLoading || isPending}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-300/80 text-xs font-semibold text-slate-800 hover:text-slate-950 transition-all cursor-pointer shadow-2xs hover:shadow-xs active:scale-98 disabled:opacity-50"
                        title="Authorized Google Login for Super Admin"
                        aria-label="Super admin Google sign-in"
                      >
                        {isGoogleLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-700" />
                        ) : (
                          <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24">
                            <path
                              fill="#4285F4"
                              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            />
                            <path
                              fill="#34A853"
                              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                            />
                            <path
                              fill="#EA4335"
                              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                            />
                          </svg>
                        )}
                        <span>Sign in with Google</span>
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 pt-0.5">
                      Google OAuth sign-in is disabled pending staging verification.
                    </p>
                  )}
                </div>
              </form>
            </div>
          ) : (
            /* ────────────────────────────────────────────────────────
               STEP 2: 2FA OTP VERIFICATION
            ──────────────────────────────────────────────────────── */
            <div key="2fa-step" className="w-full">
              <div className="flex items-center gap-2 mb-3">
                <span className="p-1.5 rounded-xl bg-blue-100 text-blue-700">
                  <ShieldCheck className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-bold tracking-wider uppercase text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
                  {userRole === 'TEACHER' ? 'Teacher Security Session' : 'Admin 2FA Security'}
                </span>
              </div>

              <h1 className="text-[26px] sm:text-[30px] font-extrabold text-slate-900 tracking-tight leading-tight">
                Two-Factor Verification
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-normal font-medium">
                Enter the 6-digit verification code sent to{' '}
                <strong className="text-slate-900">{emailHint || 'your registered contact'}</strong>.
              </p>

              {errorMessage && (
                <div
                  role="alert"
                  className="mt-4 p-3 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-2 text-red-700 text-xs sm:text-sm"
                >
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleOtpSubmit} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="otp-input"
                    className="block text-xs font-bold text-slate-800 mb-1.5 pl-1"
                  >
                    6-Digit Security Code
                  </label>
                  <input
                    id="otp-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    autoFocus
                    required
                    value={otpCode}
                    onChange={(e) => {
                      setOtpCode(e.target.value.replace(/\D/g, ''));
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="••••••"
                    className="w-full h-[52px] text-center tracking-[10px] font-mono text-2xl font-black rounded-full border border-slate-300 bg-white text-slate-900 transition-all focus:border-blue-600 focus:ring-4 focus:ring-blue-100 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isPending || otpCode.length !== 6}
                  className="w-full h-[52px] rounded-full text-white text-base font-bold transition-all shadow-lg shadow-blue-500/25 hover:shadow-xl hover:shadow-blue-500/35 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-gradient-to-r from-blue-600 to-sky-600"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <span>Verify &amp; Enter Portal</span>
                      <CheckCircle2 className="w-4 h-4" />
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between pt-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setIs2FaStep(false);
                      setOtpCode('');
                      setErrorMessage(null);
                    }}
                    className="text-slate-600 hover:text-slate-950 font-semibold cursor-pointer transition-colors"
                  >
                    ← Back to Login
                  </button>
                  <span className="text-slate-500 font-medium">Code valid for 10 min</span>
                </div>
              </form>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
