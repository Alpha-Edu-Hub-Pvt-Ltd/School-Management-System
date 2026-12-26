'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  Award,
  Ticket,
  ClipboardCheck,
  Briefcase,
  FileSpreadsheet,
  ArrowUpRight,
  Loader2,
  Lock,
  Unlock,
} from 'lucide-react';

export default function ExamControllerDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/exam-controller', { cache: 'no-store' });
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
        <Loader2 className="w-4 h-4 animate-spin text-[#b45309]" />
        <span>Loading examination control...</span>
      </div>
    );
  }

  const exams: any[] = data?.exams || [];
  const papers: any[] = data?.papers || [];
  const seating: any[] = data?.seating || [];
  const duties: any[] = data?.duties || [];
  const marksSummary: any[] = data?.marksSummary || [];
  const publishedCount = exams.filter((e) => e.is_locked || e.status === 'RESULTS_PUBLISHED').length;

  const marksByExam = new Map<string, any>();
  for (const m of marksSummary) marksByExam.set(m.exam_id, m);

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Examinations</span>
            <Award className="w-3.5 h-3.5 text-[#b45309]" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">{exams.length}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Scheduled Papers</span>
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#b45309]" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">{papers.length}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Seated Students</span>
            <Ticket className="w-3.5 h-3.5 text-[#b45309]" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">{seating.length}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Invigilation Duties</span>
            <Briefcase className="w-3.5 h-3.5 text-[#b45309]" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">{duties.length}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Published Results</span>
            <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {publishedCount}/{exams.length}
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link
          href="/institution/examinations"
          className="bg-white hover:border-[#b45309]/40 rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-800"
        >
          <span>Examinations &amp; Date-Sheet</span>
          <ArrowUpRight className="w-4 h-4 text-[#b45309]" />
        </Link>
        <Link
          href="/exam-controller/hall-tickets"
          className="bg-white hover:border-[#b45309]/40 rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-800"
        >
          <span>Hall Tickets &amp; Seating</span>
          <ArrowUpRight className="w-4 h-4 text-[#b45309]" />
        </Link>
        <Link
          href="/exam-controller/moderation"
          className="bg-white hover:border-[#b45309]/40 rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-800"
        >
          <span>Marks Moderation &amp; Publish</span>
          <ArrowUpRight className="w-4 h-4 text-[#b45309]" />
        </Link>
        <Link
          href="/institution/duties"
          className="bg-white hover:border-[#b45309]/40 rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-800"
        >
          <span>Invigilation Duties</span>
          <ArrowUpRight className="w-4 h-4 text-[#b45309]" />
        </Link>
      </div>

      {/* Exam Readiness Matrix */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Examination Readiness Matrix</h2>
          <Link href="/institution/results" className="text-xs font-semibold text-[#b45309] hover:underline">
            Open Results Ledger
          </Link>
        </div>

        {exams.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            No examinations scheduled yet. Create one in Examinations.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50/80 text-slate-500 text-left border-b border-slate-100">
                  <th className="py-2.5 px-4 font-semibold">Examination</th>
                  <th className="py-2.5 px-4 font-semibold">Window</th>
                  <th className="py-2.5 px-4 font-semibold text-center">Papers</th>
                  <th className="py-2.5 px-4 font-semibold text-center">Seated</th>
                  <th className="py-2.5 px-4 font-semibold text-center">Duties</th>
                  <th className="py-2.5 px-4 font-semibold text-center">Marks</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Publish State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {exams.map((ex) => {
                  const pCount = papers.filter((p) => p.exam_id === ex.id).length;
                  const sCount = seating.filter((s) => s.exam_id === ex.id).length;
                  const dCount = duties.filter((d) => d.exam_id === ex.id).length;
                  const mStat = marksByExam.get(ex.id);
                  const isPublished = ex.is_locked || ex.status === 'RESULTS_PUBLISHED';
                  return (
                    <tr key={ex.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{ex.title}</div>
                        <div className="text-[11px] text-slate-400">
                          {ex.term || 'Term'} · {Array.isArray(ex.target_grades) ? ex.target_grades.join(', ') : 'All'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 tabular-nums">
                        {ex.start_date || 'TBD'} {ex.end_date ? `→ ${ex.end_date}` : ''}
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-semibold text-slate-800">{pCount}</td>
                      <td className="py-3 px-4 text-center font-mono font-semibold text-slate-800">{sCount}</td>
                      <td className="py-3 px-4 text-center font-mono font-semibold text-slate-800">{dCount}</td>
                      <td className="py-3 px-4 text-center font-mono text-slate-700">
                        {mStat ? `${mStat.published_entries}/${mStat.total_entries}` : '0'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            isPublished
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-[#b45309]'
                          }`}
                        >
                          {isPublished ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                          <span>{isPublished ? 'Published & Locked' : ex.status || 'Draft'}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
