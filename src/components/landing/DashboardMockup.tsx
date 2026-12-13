import React from 'react';
import Image from 'next/image';
import { LayoutDashboard, GraduationCap, CalendarCheck, Bell, FileCheck, Clock, Users } from 'lucide-react';

const benefits: Record<string, { tag: string; title: string; description: string; icon: typeof LayoutDashboard }> = {
  'improve-communication': {
    tag: 'COMMUNICATION',
    title: 'Parent and staff communication',
    description: 'Manage institutional notices and communication from one place.',
    icon: Bell,
  },
  'increase-efficiency': {
    tag: 'OPERATIONS',
    title: 'Centralized campus operations',
    description: 'Keep institutional workflows organized around your own records.',
    icon: Clock,
  },
  'data-driven': {
    tag: 'REPORTING',
    title: 'Reports from institutional records',
    description: 'Generate academic and operational reports from database records.',
    icon: FileCheck,
  },
  'save-time': {
    tag: 'ACADEMICS',
    title: 'Attendance and academic workflows',
    description: 'Manage attendance, classes and academic activity using your institution data.',
    icon: CalendarCheck,
  },
};

export default function DashboardMockup({ activeBenefit = 'save-time' }: { activeBenefit?: string }) {
  const benefit = benefits[activeBenefit] || benefits['save-time'];
  const Icon = benefit.icon;

  return (
    <div className="w-full max-w-[620px] rounded-3xl border border-blue-100 bg-gradient-to-br from-blue-50/60 via-white to-slate-50 p-3 shadow-sm">
      <div className="flex min-h-[250px] gap-3">
        <aside className="hidden w-36 shrink-0 flex-col rounded-xl border border-slate-100 bg-white p-3 md:flex">
          <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
            <Image src="/images/dashboard/logo_crest.png" alt="Alpha Edu Hub Logo" width={22} height={22} className="object-contain" />
            <span className="text-xs font-bold text-slate-900">Alpha Edu Hub</span>
          </div>
          <div className="space-y-3 text-xs text-slate-500">
            <div className="flex items-center gap-2"><LayoutDashboard className="h-3.5 w-3.5" /> Dashboard</div>
            <div className="flex items-center gap-2"><GraduationCap className="h-3.5 w-3.5" /> Students</div>
            <div className="flex items-center gap-2"><Users className="h-3.5 w-3.5" /> Staff</div>
            <div className="flex items-center gap-2"><CalendarCheck className="h-3.5 w-3.5" /> Attendance</div>
          </div>
        </aside>
        <section className="flex min-w-0 flex-1 flex-col rounded-xl border border-slate-100 bg-white p-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <p className="text-[10px] font-bold tracking-wider text-blue-600">{benefit.tag}</p>
              <h3 className="mt-1 text-sm font-bold text-slate-900">{benefit.title}</h3>
            </div>
            <Icon className="h-5 w-5 text-blue-600" />
          </div>
          <div className="my-auto rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center">
            <p className="text-xs font-semibold text-slate-700">No institutional records in this preview</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">{benefit.description} Actual figures appear only when retrieved from the database.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
