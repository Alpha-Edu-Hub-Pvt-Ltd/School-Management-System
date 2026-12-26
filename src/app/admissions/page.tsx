'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  UserPlus,
  UserCheck,
  FileCheck2,
  ArrowUpRight,
  Loader2,
  GraduationCap,
} from 'lucide-react';

export default function AdmissionsDashboardPage() {
  const [data, setData] = useState<{
    leads: any[];
    seatMatrix: any[];
    stageCounts: Record<string, number>;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/admissions', { cache: 'no-store' });
      const json = await res.json();
      if (res.ok && json.success) setData(json);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading && !data) {
    return (
      <div className="py-20 flex items-center justify-center text-slate-400 gap-2 text-xs font-medium">
        <Loader2 className="w-4 h-4 animate-spin text-[#4f46e5]" />
        <span>Loading admissions pipeline...</span>
      </div>
    );
  }

  const sc = data?.stageCounts || {};
  const totalSeats = (data?.seatMatrix || []).reduce((a, b) => a + b.max_capacity, 0);
  const totalOccupied = (data?.seatMatrix || []).reduce((a, b) => a + b.enrolled, 0);
  const seatPct = totalSeats > 0 ? Math.round((totalOccupied / totalSeats) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Funnel Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'New Enquiries', key: 'ENQUIRY', color: 'text-slate-900' },
          { label: 'Counseling', key: 'COUNSELING', color: 'text-[#4f46e5]' },
          { label: 'Docs Verified', key: 'DOCUMENT_VERIFICATION', color: 'text-sky-700' },
          { label: 'Approved', key: 'APPROVED', color: 'text-emerald-700' },
          { label: 'Enrolled', key: 'ENROLLED', color: 'text-emerald-700' },
        ].map((stage) => (
          <div
            key={stage.key}
            className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4"
          >
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              {stage.label}
            </div>
            <div className={`text-2xl font-bold mt-1 tabular-nums ${stage.color}`}>
              {sc[stage.key] || 0}
            </div>
          </div>
        ))}
      </div>

      {/* Quick Action Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link
          href="/admissions/pipeline"
          className="bg-white hover:border-[#4f46e5]/40 rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-800 group"
        >
          <span className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#4f46e5]" />
            <span>Open Enquiry Pipeline</span>
          </span>
          <ArrowUpRight className="w-4 h-4 text-[#4f46e5]" />
        </Link>
        <Link
          href="/admissions/seats"
          className="bg-white hover:border-[#4f46e5]/40 rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-800 group"
        >
          <span className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-[#4f46e5]" />
            <span>Seat Matrix ({seatPct}%)</span>
          </span>
          <ArrowUpRight className="w-4 h-4 text-[#4f46e5]" />
        </Link>
        <Link
          href="/institution/students/onboard"
          className="bg-white hover:border-[#4f46e5]/40 rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-800 group"
        >
          <span className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#4f46e5]" />
            <span>Direct Student Enroll</span>
          </span>
          <ArrowUpRight className="w-4 h-4 text-[#4f46e5]" />
        </Link>
        <Link
          href="/institution/students"
          className="bg-white hover:border-[#4f46e5]/40 rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-800 group"
        >
          <span className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-[#4f46e5]" />
            <span>Student Directory</span>
          </span>
          <ArrowUpRight className="w-4 h-4 text-[#4f46e5]" />
        </Link>
      </div>

      {/* Main Split: Recent Leads + Live Seat Availability */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Enquiries</h2>
            <Link href="/admissions/pipeline" className="text-xs font-semibold text-[#4f46e5] hover:underline">
              Manage Pipeline
            </Link>
          </div>
          {data?.leads && data.leads.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50/80 text-slate-500 text-left border-b border-slate-100">
                    <th className="py-2.5 px-4 font-semibold">Applicant</th>
                    <th className="py-2.5 px-4 font-semibold">Target</th>
                    <th className="py-2.5 px-4 font-semibold">Source</th>
                    <th className="py-2.5 px-4 font-semibold">Stage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.leads.slice(0, 8).map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">{l.applicant_name}</div>
                        <div className="text-[11px] text-slate-400">
                          {l.parent_name} · {l.parent_phone}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-700">{l.target_grade}</td>
                      <td className="py-2.5 px-4 text-slate-500">{l.source}</td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-[#4f46e5] font-semibold text-[11px]">
                          {l.stage.replace('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              No enquiries logged yet. Add applicants in Enquiry Pipeline.
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Seat Occupancy</h2>
            <span className="text-xs font-mono text-slate-500">
              {totalOccupied} / {totalSeats}
            </span>
          </div>
          {data?.seatMatrix && data.seatMatrix.length > 0 ? (
            <div className="p-4 space-y-3">
              {data.seatMatrix.slice(0, 10).map((c) => {
                const pct = Math.min(100, Math.round((c.enrolled / c.max_capacity) * 100));
                return (
                  <div key={c.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">{c.class_label}</span>
                      <span className="tabular-nums text-slate-600">
                        {c.enrolled}/{c.max_capacity} · <strong className="text-[#4f46e5]">{c.available} free</strong>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${pct >= 95 ? 'bg-rose-500' : 'bg-[#4f46e5]'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">No active classes configured.</div>
          )}
        </div>
      </div>
    </div>
  );
}
