'use client';

import React, { useState, useEffect } from 'react';
import { Download, Users, CheckCircle2, Award, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';

export default function ReportsModule() {
  const { institution } = useInstitution();
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState({ rosters: 0, attendance: 0, results: 0, receipts: 0 });
  const [subjectAnalytics, setSubjectAnalytics] = useState<any[]>([]);

  const fetchSummary = async () => {
    try {
      setLoading(true);
      const [sumRes, subRes] = await Promise.all([
        fetch('/api/institution/reports?type=summary'),
        fetch('/api/institution/reports?type=subject_analytics'),
      ]);
      const data = await sumRes.json();
      if (data.success && data.counts) setCounts(data.counts);
      const subData = await subRes.json();
      if (subData.success && Array.isArray(subData.subjects)) {
        setSubjectAnalytics(subData.subjects);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, [institution?.id]);

  const exportsList = [
    {
      id: 'rosters',
      title: 'Class Rosters',
      count: `${counts.rosters} Students`,
      icon: Users,
      href: '/api/institution/reports?type=rosters&format=csv',
    },
    {
      id: 'attendance',
      title: 'Attendance Summary',
      count: `${counts.attendance} Records`,
      icon: CheckCircle2,
      href: '/api/institution/reports?type=attendance&format=csv',
    },
    {
      id: 'results',
      title: 'Exam Results',
      count: `${counts.results} Marks`,
      icon: Award,
      href: '/api/institution/reports?type=results&format=csv',
    },
  ];

  return (
    <div className="space-y-5 max-w-5xl mx-auto pb-12">
      <div className="flex items-center justify-end pb-2 border-b border-slate-200/70">
        <button
          onClick={fetchSummary}
          className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
          title="Refresh"
        >
          <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {exportsList.map((rep) => {
          const Icon = rep.icon;
          return (
            <div key={rep.id} className="bg-white rounded-2xl p-5 border border-slate-200 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#185adb] flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium">
                  {rep.count}
                </span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-sm font-semibold text-slate-900">{rep.title}</span>
                <a
                  href={rep.href}
                  download
                  className="px-3.5 py-1.5 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {/* Subject-Level Analytics Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Subject-Wise Result Analytics</h3>
          <span className="text-[11px] font-medium text-slate-500">Grouped by Canonical Subject ID</span>
        </div>
        {subjectAnalytics.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No published exam marks available yet for subject-level comparison.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">Subject</th>
                  <th className="px-4 py-2.5">Sections</th>
                  <th className="px-4 py-2.5">Evaluated</th>
                  <th className="px-4 py-2.5">Pass Rate</th>
                  <th className="px-4 py-2.5">Avg %</th>
                  <th className="px-4 py-2.5">Highest %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subjectAnalytics.map((s) => (
                  <tr key={s.subject_key} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {s.subject_name}{' '}
                      {s.subject_code ? <span className="text-[10px] text-slate-400">({s.subject_code})</span> : null}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{s.sections_count}</td>
                    <td className="px-4 py-2.5 text-slate-600">{s.evaluated_count}</td>
                    <td className="px-4 py-2.5 font-bold text-emerald-700">{s.pass_rate}%</td>
                    <td className="px-4 py-2.5 font-semibold text-[#185adb]">{s.avg_percentage ?? 0}%</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">{s.highest_percentage ?? 0}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
