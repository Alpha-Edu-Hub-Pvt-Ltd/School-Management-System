'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, ArrowRight, Sparkles } from 'lucide-react';
import Link from 'next/link';

export default function AssignmentsRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    const timer = setTimeout(() => {
      router.replace('/teacher?view=assignments');
    }, 800);
    return () => clearTimeout(timer);
  }, [router]);

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200/90 p-8 text-center shadow-sm space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mx-auto">
          <BookOpen className="w-7 h-7" />
        </div>
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-100">
            Teacher Workspace Domain
          </span>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight mt-2">
            Class Homework & Assignments
          </h2>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            Class coursework, chapter assignments, and homework evaluation rubrics are managed directly by class subject educators.
          </p>
        </div>

        <div className="pt-2">
          <Link
            href="/teacher?view=assignments"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Open Teacher Assignment Directory</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
