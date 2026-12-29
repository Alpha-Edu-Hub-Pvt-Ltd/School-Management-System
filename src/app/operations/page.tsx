'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Bus,
  Megaphone,
  MessageSquareWarning,
  Package,
  RotateCcw,
} from 'lucide-react';

export default function OperationsDashboardPage() {
  const [libSummary, setLibSummary] = useState({ totalCopies: 0, activeLoans: 0, overdueCount: 0 });
  const [invSummary, setInvSummary] = useState({ totalItems: 0, lowStockCount: 0 });
  const [busesCount, setBusesCount] = useState(0);
  const [activeTripsCount, setActiveTripsCount] = useState(0);
  const [openTicketsCount, setOpenTicketsCount] = useState(0);

  useEffect(() => {
    Promise.all([
      fetch('/api/institution/library').then((r) => r.json()).catch(() => null),
      fetch('/api/institution/inventory').then((r) => r.json()).catch(() => null),
      fetch('/api/institution/transport').then((r) => r.json()).catch(() => null),
      fetch('/api/institution/tickets').then((r) => r.json()).catch(() => null),
    ]).then(([lib, inv, tr, tk]) => {
      if (lib?.success && lib.summary) {
        setLibSummary({
          totalCopies: Number(lib.summary.totalCopies || 0),
          activeLoans: Number(lib.summary.activeLoans || 0),
          overdueCount: Number(lib.summary.overdueCount || 0),
        });
      }
      if (inv?.success && inv.summary) {
        setInvSummary({
          totalItems: Number(inv.summary.totalItems || 0),
          lowStockCount: Number(inv.summary.lowStockCount || 0),
        });
      }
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
    <div className="space-y-5 pb-16 max-w-7xl mx-auto">
      {/* Balanced Colored KPI Strip across Library, Transport & RMS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-indigo-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Library Books</span>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{libSummary.totalCopies}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{libSummary.activeLoans} active loans</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
            <BookOpen className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-rose-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-rose-500">Overdue Returns</span>
            <div className="text-2xl font-bold text-rose-600 tabular-nums mt-1">{libSummary.overdueCount}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Library clearance queue</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600">
            <RotateCcw className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-cyan-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Fleet &amp; Trips</span>
            <div className="text-2xl font-bold text-[#0284c7] tabular-nums mt-1">{busesCount}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{activeTripsCount} trip(s) live</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-cyan-50 border border-cyan-100 flex items-center justify-center text-[#0284c7]">
            <Bus className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-amber-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Open Tickets</span>
            <div className="text-2xl font-bold text-amber-600 tabular-nums mt-1">{openTicketsCount}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Grievances &amp; facility</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
            <MessageSquareWarning className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Balanced 4-Module Operations Launchpad */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link
          href="/operations/library"
          className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:border-indigo-300 transition-all flex items-center justify-between group"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Library &amp; LMS</h3>
              <span className="text-xs text-slate-500">Catalog, issue/return, fines &amp; TC clearance</span>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition-colors" />
        </Link>

        <Link
          href="/operations/inventory"
          className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:border-violet-300 transition-all flex items-center justify-between group"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-violet-50 border border-violet-100 text-violet-600 flex items-center justify-center">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Inventory &amp; Assets</h3>
              <span className="text-xs text-slate-500">
                {invSummary.totalItems} assets · {invSummary.lowStockCount} low-stock alert(s)
              </span>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-violet-600 transition-colors" />
        </Link>

        <Link
          href="/operations/transport"
          className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:border-cyan-300 transition-all flex items-center justify-between group"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-cyan-50 border border-cyan-100 text-[#0284c7] flex items-center justify-center">
              <Bus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Transport &amp; Fleet</h3>
              <span className="text-xs text-slate-500">Buses, checkpoints, crew &amp; conductor logs</span>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0284c7] transition-colors" />
        </Link>

        <Link
          href="/institution/grievances"
          className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:border-amber-300 transition-all flex items-center justify-between group"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center">
              <MessageSquareWarning className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Grievances &amp; RMS</h3>
              <span className="text-xs text-slate-500">Campus, transport &amp; facility tickets</span>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-amber-600 transition-colors" />
        </Link>

        <Link
          href="/institution/notices"
          className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:border-emerald-300 transition-all flex items-center justify-between group"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Campus Notices</h3>
              <span className="text-xs text-slate-500">View &amp; broadcast circulars</span>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 transition-colors" />
        </Link>
      </div>
    </div>
  );
}
