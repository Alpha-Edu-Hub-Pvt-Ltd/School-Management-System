'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  LayoutDashboard, Users, GraduationCap, BookOpen, FileText, Mail,
  BarChart3, Settings, Calendar, Bell,
} from 'lucide-react';

const navItems = [
  { label: 'Dashboard', icon: LayoutDashboard },
  { label: 'Students', icon: GraduationCap },
  { label: 'Teachers', icon: Users },
  { label: 'Classes', icon: BookOpen },
  { label: 'Academics', icon: FileText },
  { label: 'Communication', icon: Mail },
  { label: 'Reports', icon: BarChart3 },
  { label: 'Settings', icon: Settings },
];

export default function HeroDashboardCard() {
  const [activeTab, setActiveTab] = useState('Dashboard');

  return (
    <div className="relative mx-auto w-full max-w-[600px] select-none">
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        <div className="flex min-h-[340px] flex-col sm:flex-row">
          <aside className="w-full shrink-0 bg-[#0D1629] p-3 text-slate-300 sm:w-40">
            <div className="mb-3 flex items-center gap-2 border-b border-slate-800 pb-3">
              <Image src="/images/dashboard/logo_crest.png" alt="Alpha Edu Hub" width={24} height={24} className="object-contain" />
              <div>
                <div className="text-xs font-bold text-white">Alpha Edu Hub</div>
                <div className="text-[10px] text-slate-400">School ERP</div>
              </div>
            </div>
            <nav className="space-y-1">
              {navItems.map(({ label, icon: Icon }) => (
                <button key={label} type="button" onClick={() => setActiveTab(label)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs transition-colors ${activeTab === label ? 'bg-blue-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}>
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          </aside>

          <main className="flex min-w-0 flex-1 flex-col bg-slate-50 p-4">
            <header className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{activeTab}</h3>
                <p className="mt-1 text-xs text-slate-500">Institution data is shown after you sign in.</p>
              </div>
              <div className="flex items-center gap-2 text-slate-500">
                <Calendar className="h-4 w-4" />
                <Bell className="h-4 w-4" />
              </div>
            </header>

            <section className="mt-4 grid flex-1 place-items-center rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
              <div className="max-w-xs">
                <LayoutDashboard className="mx-auto h-8 w-8 text-slate-400" />
                <h4 className="mt-3 text-sm font-semibold text-slate-800">Live institutional data</h4>
                <p className="mt-1 text-xs leading-5 text-slate-500">Records, totals and reports are loaded from your institution database. No sample records are displayed here.</p>
              </div>
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}
