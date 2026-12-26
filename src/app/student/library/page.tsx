'use client';

import React, { useEffect, useState } from 'react';
import { Library, Loader2 } from 'lucide-react';
import { ModuleGate } from '@/components/shared/ModuleGate';

export default function StudentLibraryPage() {
  const [loans, setLoans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/student/library', { cache: 'no-store' });
        const json = await res.json();
        if (res.ok && json.success) setLoans(json.loans || []);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <ModuleGate moduleKey="library">
      <div className="space-y-6 p-4 md:p-6">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
          <Library className="h-6 w-6 text-[#185adb]" />
          My Library Records
        </h1>
        {loading ? (
          <div className="flex items-center justify-center py-12 text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#185adb]" />
            Loading books...
          </div>
        ) : (
          <div className="space-y-2">
            {loans.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm">
                <div>
                  <div className="font-semibold text-slate-900">{l.title}</div>
                  <div className="text-slate-500">{l.author} · Acc# {l.accession_number}</div>
                </div>
                <div className="text-right">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold capitalize text-slate-700">{l.status}</span>
                  <div className="mt-1 text-[11px] text-slate-500">Due: {new Date(l.due_at).toLocaleDateString()}</div>
                </div>
              </div>
            ))}
            {loans.length === 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                You have no borrowed books yet.
              </div>
            )}
          </div>
        )}
      </div>
    </ModuleGate>
  );
}
