'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Crown, Users, GraduationCap, CreditCard, ClipboardCheck, Sparkles, Loader2 } from 'lucide-react';
import { ModuleGate } from '@/components/shared/ModuleGate';

export default function PrincipalDashboardPage() {
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/institution/principal/overview', { cache: 'no-store' });
        const data = await res.json();
        if (!active) return;
        if (res.ok && data.success) setOverview(data.overview);
        else setError(data.error || 'Could not load Principal overview.');
      } catch {
        if (active) setError('Network error loading Principal overview.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <ModuleGate moduleKey="principal_dashboard">
      <div className="space-y-6 p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
              <Crown className="h-6 w-6 text-[#185adb]" />
              Principal Executive Desk
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Real-time academic, attendance, admissions, finance, and governance snapshot for your institution.
            </p>
          </div>
          <Link
            href="/institution/approvals"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#185adb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#144bb8]"
          >
            <ClipboardCheck className="h-4 w-4" />
            Approvals Inbox ({overview?.approvals?.pendingCount ?? 0})
          </Link>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>
        )}

        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#185adb]" />
            Loading executive metrics...
          </div>
        ) : overview ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Active Students</span>
                  <GraduationCap className="h-4 w-4 text-[#185adb]" />
                </div>
                <div className="mt-2 text-2xl font-bold text-slate-900">{overview.students.total}</div>
                <div className="mt-1 text-xs text-slate-500">Avg Attendance: {overview.students.avgAttendance}%</div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Active Staff</span>
                  <Users className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="mt-2 text-2xl font-bold text-slate-900">{overview.staff.active}</div>
                <div className="mt-1 text-xs text-slate-500">Total records: {overview.staff.total}</div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Fee Collection</span>
                  <CreditCard className="h-4 w-4 text-indigo-600" />
                </div>
                <div className="mt-2 text-2xl font-bold text-slate-900">{overview.finance.collectionPct}%</div>
                <div className="mt-1 text-xs text-slate-500">
                  ₹{Number(overview.finance.totalPaid || 0).toLocaleString('en-IN')} collected
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Admissions</span>
                  <ClipboardCheck className="h-4 w-4 text-amber-600" />
                </div>
                <div className="mt-2 text-2xl font-bold text-slate-900">{overview.admissions.enrolled}</div>
                <div className="mt-1 text-xs text-slate-500">of {overview.admissions.totalApplications} applications</div>
              </div>
            </div>

            <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Sparkles className="h-4 w-4 text-[#185adb]" />
                Grounded Executive Insights
              </h2>
              <ul className="mt-3 space-y-2 text-xs text-slate-700">
                {(overview.insights || []).length > 0 ? (
                  overview.insights.map((line: string, i: number) => (
                    <li key={i} className="rounded-xl bg-white px-3.5 py-2.5 shadow-2xs">
                      {line}
                    </li>
                  ))
                ) : (
                  <li className="text-slate-500">All tracked school metrics look healthy.</li>
                )}
              </ul>
            </div>
          </>
        ) : null}
      </div>
    </ModuleGate>
  );
}
