'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

export default function AdmissionsSeatsPage() {
  const [seatMatrix, setSeatMatrix] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/institution/admissions', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setSeatMatrix(d.seatMatrix || []);
          setLeads(d.leads || []);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="py-16 flex items-center justify-center text-xs text-slate-400 gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-[#4f46e5]" />
        <span>Loading seat matrix...</span>
      </div>
    );
  }

  const pendingDocs = leads.filter((l) => l.stage !== 'ENROLLED' && l.stage !== 'REJECTED');

  return (
    <div className="space-y-5">
      {/* Seat Matrix Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {seatMatrix.length === 0 ? (
          <div className="col-span-full bg-white rounded-xl border border-slate-200/80 p-10 text-center text-xs text-slate-400">
            No active classes configured yet.
          </div>
        ) : (
          seatMatrix.map((c) => {
            const pct = Math.min(100, Math.round((c.enrolled / c.max_capacity) * 100));
            return (
              <div
                key={c.id}
                className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{c.class_label}</div>
                    <div className="text-[11px] text-slate-500">
                      {c.homeroom_teacher_name || 'No homeroom'}
                      {c.room_number ? ` · Rm ${c.room_number}` : ''}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      c.available > 5
                        ? 'bg-indigo-50 text-[#4f46e5]'
                        : c.available > 0
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {c.available} free
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${pct >= 95 ? 'bg-rose-500' : 'bg-[#4f46e5]'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>{c.enrolled} enrolled</span>
                  <span>Capacity {c.max_capacity} ({pct}%)</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Document Verification Checklist Overview */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Applicant Document Readiness</h2>
          <span className="text-xs font-mono text-slate-500">{pendingDocs.length} active</span>
        </div>
        {pendingDocs.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">No pending applicants.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50/80 text-slate-500 text-left border-b border-slate-100">
                  <th className="py-2.5 px-4 font-semibold">Applicant</th>
                  <th className="py-2.5 px-4 font-semibold">Target</th>
                  <th className="py-2.5 px-4 font-semibold text-center">Birth Cert</th>
                  <th className="py-2.5 px-4 font-semibold text-center">TC</th>
                  <th className="py-2.5 px-4 font-semibold text-center">Marksheet</th>
                  <th className="py-2.5 px-4 font-semibold text-center">Photo</th>
                  <th className="py-2.5 px-4 font-semibold text-center">ID Proof</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingDocs.map((l) => {
                  const docs = l.documents || {};
                  return (
                    <tr key={l.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{l.applicant_name}</td>
                      <td className="py-2.5 px-4 text-slate-600">{l.target_grade}</td>
                      {[
                        'birth_certificate',
                        'transfer_certificate',
                        'previous_marksheet',
                        'passport_photo',
                        'id_proof',
                      ].map((k) => (
                        <td key={k} className="py-2.5 px-4 text-center">
                          {docs[k] ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-slate-300 mx-auto" />
                          )}
                        </td>
                      ))}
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
