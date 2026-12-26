'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShieldCheck, Lock, Loader2, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';

export default function AcceptInvitePage() {
  const [token, setToken] = useState('');
  const [type, setType] = useState<'staff' | 'admin'>('staff');
  const [info, setInfo] = useState<{ displayName: string; loginId: string; institutionName: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ loginId: string; portal?: string | null } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const t = (params.get('token') || '').trim();
    const tp = params.get('type') === 'admin' ? 'admin' : 'staff';
    setToken(t);
    setType(tp);
    if (!t) {
      setError('Missing invitation token.');
      setLoading(false);
      return;
    }

    (async () => {
      try {
        const res = await fetch(
          `/api/auth/accept-invite?token=${encodeURIComponent(t)}&type=${tp}`,
          { cache: 'no-store' }
        );
        const data = await res.json();
        if (res.ok && data.success) {
          setInfo({
            displayName: data.displayName,
            loginId: data.loginId,
            institutionName: data.institutionName,
          });
        } else {
          setError(data.error || 'Invitation link is invalid or expired.');
        }
      } catch {
        setError('Unable to verify invitation link.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/accept-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, type, password, confirmPassword }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDone({ loginId: data.loginId, portal: data.portal });
      } else {
        setError(data.error || 'Could not set password.');
      }
    } catch {
      setError('Network error while setting password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F4F6FA] p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#185adb] to-[#3e83f7] text-lg font-extrabold text-white">
            α
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">Alpha Edu Hub</div>
            <div className="text-xs text-slate-500">Secure Account Setup</div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#185adb]" />
            Verifying invitation link...
          </div>
        ) : done ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                Password Set Successfully
              </div>
              <p className="mt-2 text-xs leading-relaxed">
                Your login ID is <code className="rounded bg-white px-1.5 py-0.5 font-mono font-bold">{done.loginId}</code>.
              </p>
            </div>
            <Link
              href={done.portal ? `/login?portal=${encodeURIComponent(done.portal)}` : '/portals'}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#185adb] px-4 py-3 text-sm font-bold text-white hover:bg-[#144bb8]"
            >
              Continue to Sign In
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : !info ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error || 'Invitation link is invalid or expired.'}</span>
            </div>
            <Link href="/login" className="block text-center text-xs font-semibold text-[#185adb] hover:underline">
              Return to Login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3.5 text-xs text-slate-700">
              <div className="flex items-center gap-1.5 font-bold text-[#185adb]">
                <ShieldCheck className="h-4 w-4" />
                {type === 'admin' ? 'School Admin Setup' : 'Department Staff Setup'}
              </div>
              <div className="mt-1"><strong>{info.displayName}</strong> · {info.institutionName}</div>
              <div className="mt-1">
                Login ID: <code className="rounded bg-white px-1.5 py-0.5 font-mono font-bold text-slate-900">{info.loginId}</code>
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">New Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 chars, A-Z, a-z, 0-9, symbol"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-[#185adb] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Confirm Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-[#185adb] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#185adb] px-4 py-3 text-sm font-bold text-white hover:bg-[#144bb8] disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>Activate Account</span>
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
