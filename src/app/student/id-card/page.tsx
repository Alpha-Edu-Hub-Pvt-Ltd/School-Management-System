'use client';

import React, { useEffect, useState } from 'react';
import { QrCode, ShieldCheck, Loader2 } from 'lucide-react';
import { ModuleGate } from '@/components/shared/ModuleGate';

export default function StudentIdCardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/student/id-card', { cache: 'no-store' });
        const json = await res.json();
        if (res.ok && json.success) setData(json);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <ModuleGate moduleKey="smart_id">
      <div className="space-y-6 p-4 md:p-6">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
          <QrCode className="h-6 w-6 text-[#185adb]" />
          My Digital Smart ID
        </h1>

        {loading ? (
          <div className="flex items-center justify-center py-12 text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#185adb]" />
            Loading ID card...
          </div>
        ) : (
          <div className="max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-md">
            <div className="rounded-2xl bg-[#185adb] p-4 text-white">
              <div className="text-xs font-medium opacity-80">{data?.student?.institution_name || 'Alpha Edu Hub'}</div>
              <div className="mt-1 text-lg font-bold">{data?.student?.full_name || 'Student'}</div>
              <div className="text-xs opacity-90">
                {data?.student?.class_grade} {data?.student?.section} · {data?.student?.student_code}
              </div>
            </div>
            <div className="mt-4 flex flex-col items-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center">
              <QrCode className="h-16 w-16 text-slate-700" />
              <div className="mt-2 font-mono text-xs font-semibold text-slate-800">
                {data?.card?.card_number || 'Pending Issuance'}
              </div>
              {data?.card?.token_prefix && (
                <div className="mt-1 text-[11px] text-slate-500">Token ref: {data.card.token_prefix}••••</div>
              )}
              <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[10px] font-semibold text-emerald-700">
                <ShieldCheck className="h-3 w-3" />
                Zero-PII Opaque QR
              </div>
            </div>
          </div>
        )}
      </div>
    </ModuleGate>
  );
}
