import React from 'react';
import Link from 'next/link';
import { Compass, Home, Building2, GraduationCap } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6 selection:bg-indigo-100 selection:text-indigo-900">
      <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-slate-200 shadow-xl text-center space-y-6">
        <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto shadow-sm">
          <Compass className="w-7 h-7" />
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] font-mono font-bold tracking-wider uppercase text-indigo-600">
            HTTP 404
          </span>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Institutional Resource Not Found
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            The workspace, route, or institutional shard you requested does not exist or has been relocated.
          </p>
        </div>

        <div className="pt-2 space-y-2">
          <Link
            href="/"
            className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-2 transition-colors"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Return to Super Admin</span>
          </Link>
          <div className="grid grid-cols-2 gap-2">
            <Link
              href="/institution"
              className="py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>School Admin</span>
            </Link>
            <Link
              href="/teacher"
              className="py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Teacher Workspace</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
