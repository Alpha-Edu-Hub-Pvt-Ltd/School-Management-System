'use client';

import React, { useState, useEffect } from 'react';
import { Download, Users, CheckCircle2, Award, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';

export default function ReportsModule() {
  const { institution } = useInstitution();
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState({ rosters: 0, attendance: 0, results: 0, receipts: 0 });

  const fetchSummary = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/reports?type=summary');
      const data = await res.json();
      if (data.success && data.counts) setCounts(data.counts);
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
    </div>
  );
}
