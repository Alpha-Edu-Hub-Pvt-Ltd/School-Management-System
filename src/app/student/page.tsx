'use client';

import React, { useEffect, useState } from 'react';
import { GraduationCap, Bell, Library, QrCode, Loader2 } from 'lucide-react';
import Link from 'next/link';

export default function StudentDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/student/dashboard', { cache: 'no-store' });
        const json = await res.json();
        if (res.ok && json.success) setData(json);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#185adb]" />
        Loading your portal...
      </div>
    );
  }

  const stu = data?.student;
  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="rounded-2xl bg-gradient-to-r from-[#185adb] to-[#3e83f7] p-6 text-white shadow-sm">
        <div className="flex items-center gap-3">
          <GraduationCap className="h-8 w-8" />
          <div>
            <h1 className="text-xl font-bold">Welcome, {stu?.full_name || 'Student'}</h1>
            <p className="text-xs text-blue-100">
              {stu ? `${stu.class_grade} ${stu.section} · Roll ${stu.roll_number || '—'} · ${stu.student_code}` : 'Self-service Student Portal'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">Attendance</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{stu?.attendance_percentage ?? 0}%</div>
        </div>
        <Link href="/student/library" className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-[#3e83f7]">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Active Library Loans</span>
            <Library className="h-4 w-4 text-[#185adb]" />
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{data?.activeLibraryLoans ?? 0}</div>
        </Link>
        <Link href="/student/id-card" className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-[#3e83f7]">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Digital ID Card</span>
            <QrCode className="h-4 w-4 text-[#185adb]" />
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-900">
            {data?.activeIdCard?.card_number || 'Not issued yet'}
          </div>
        </Link>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Bell className="h-4 w-4 text-[#185adb]" />
          Recent Notices
        </h2>
        <div className="mt-3 space-y-2">
          {(data?.notices || []).map((n: any) => (
            <div key={n.id} className="rounded-xl border border-slate-100 p-3 text-xs">
              <div className="font-semibold text-slate-900">{n.title}</div>
              <p className="mt-1 text-slate-600">{n.content}</p>
            </div>
          ))}
          {(data?.notices || []).length === 0 && (
            <p className="py-4 text-xs text-slate-500">No announcements right now.</p>
          )}
        </div>
      </div>
    </div>
  );
}
