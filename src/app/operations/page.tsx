'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bus, Megaphone, MessageSquareWarning, ArrowRight, Activity } from 'lucide-react';

export default function OperationsDashboardPage() {
  const [busesCount, setBusesCount] = useState(0);
  const [activeTripsCount, setActiveTripsCount] = useState(0);
  const [openTicketsCount, setOpenTicketsCount] = useState(0);

  useEffect(() => {
    Promise.all([
      fetch('/api/institution/transport').then((r) => r.json()).catch(() => null),
      fetch('/api/institution/tickets').then((r) => r.json()).catch(() => null),
    ]).then(([tr, tk]) => {
      if (tr?.success) {
        setBusesCount((tr.buses || []).length);
        setActiveTripsCount((tr.activeTrips || []).length);
      }
      if (tk?.success) {
        const open = (tk.tickets || []).filter((t: any) => !['RESOLVED', 'CLOSED'].includes(t.status));
        setOpenTicketsCount(open.length);
      }
    });
  }, []);

  return (
    <div className="space-y-5 pb-16">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="text-xs font-medium text-slate-500">Fleet Buses</span>
          <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-1">{busesCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="text-xs font-medium text-slate-500">Trips In Progress</span>
          <div className="text-2xl font-semibold text-emerald-700 tabular-nums mt-1">{activeTripsCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="text-xs font-medium text-slate-500">Open Operations Tickets</span>
          <div className="text-2xl font-semibold text-[#0284c7] tabular-nums mt-1">{openTicketsCount}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          href="/institution/transport"
          className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#0284c7]/50 transition-colors flex items-center justify-between group"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-cyan-50 text-[#0284c7] flex items-center justify-center">
              <Bus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Transport &amp; Fleet</h3>
              <span className="text-xs text-slate-500">Buses, checkpoints &amp; conductor logs</span>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0284c7]" />
        </Link>

        <Link
          href="/institution/grievances"
          className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#0284c7]/50 transition-colors flex items-center justify-between group"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-sky-50 text-[#185adb] flex items-center justify-center">
              <MessageSquareWarning className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Grievances &amp; RMS</h3>
              <span className="text-xs text-slate-500">Transport &amp; facility tickets</span>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0284c7]" />
        </Link>

        <Link
          href="/institution/notices"
          className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#0284c7]/50 transition-colors flex items-center justify-between group"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Campus Notices</h3>
              <span className="text-xs text-slate-500">View &amp; broadcast circulars</span>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0284c7]" />
        </Link>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/90 p-4 flex items-center gap-2.5 text-xs text-slate-600">
        <Activity className="w-4 h-4 text-[#0284c7]" />
        <span>Operations Desk isolates Transport, Facility/RMS, and Notices away from Finance, Payroll, and Exams.</span>
      </div>
    </div>
  );
}
