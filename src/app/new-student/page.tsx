'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  GraduationCap,
  Sparkles,
  Clock,
  BookOpen,
  CalendarDays,
  FileCheck2,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Compass,
  LayoutDashboard,
  LogOut,
  Loader2,
  Megaphone,
  User,
  ChevronRight,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { performSecureLogout } from '@/lib/logout';

export default function NewStudentPage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'timetable' | 'grades' | 'assignments' | 'attendance' | 'notices'>('overview');
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    await performSecureLogout('/login');
  };

  const navItems = [
    { id: 'overview', label: 'Student Overview', icon: LayoutDashboard },
    { id: 'timetable', label: 'Class Timetable', icon: CalendarDays },
    { id: 'grades', label: 'Report Cards & Marks', icon: FileCheck2 },
    { id: 'assignments', label: 'Homework & Tasks', icon: BookOpen },
    { id: 'attendance', label: 'My Attendance', icon: Compass },
    { id: 'notices', label: 'Notices & Circulars', icon: Megaphone },
  ] as const;

  const upcomingModules = [
    {
      icon: CalendarDays,
      title: 'Timetable & Class Schedule',
      desc: 'Live period tracking with real-time room assignments and teacher availability.',
    },
    {
      icon: FileCheck2,
      title: 'Gradebook & Exams',
      desc: 'Automated report card generation, continuous assessments, and CBSE/ICSE analytics.',
    },
    {
      icon: BookOpen,
      title: 'Digital Assignments & Homework',
      desc: 'Online submission engine with immediate teacher grading and rubric feedback.',
    },
    {
      icon: Compass,
      title: 'Attendance & Leave Requests',
      desc: 'Real-time biometric & period-wise attendance records with digital leaves.',
    },
  ];

  return (
    <div className="flex h-screen overflow-hidden bg-gradient-to-br from-[#F8FAFD] via-slate-50 to-blue-50/25">
      {/* 1. STUDENT SIDEBAR */}
      <aside className="w-64 bg-slate-900 border-r border-slate-800 flex flex-col justify-between shrink-0 h-screen select-none z-20">
        <div className="flex flex-col min-h-0">
          {/* Brand Header */}
          <div className="h-[70px] min-h-[70px] px-5 flex items-center gap-3 border-b border-slate-800">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20 font-black text-base shrink-0">
              α
            </div>
            <div className="min-w-0">
              <div className="font-bold text-white text-sm tracking-tight truncate">Alpha Edu Hub</div>
              <div className="text-[10px] text-blue-400 font-medium truncate uppercase tracking-wider">Student Portal</div>
            </div>
          </div>

          {/* Navigation Items */}
          <nav className="p-3 space-y-1 overflow-y-auto">
            <div className="px-3 pb-2 pt-1 text-[11px] font-mono font-bold tracking-wider text-slate-400 uppercase">
              Student Workspace
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all text-left group cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer with Status & End-to-End Log Out */}
        <div className="p-3 border-t border-slate-800 bg-slate-900/60 space-y-2">
          <div className="px-3 py-2 rounded-xl bg-slate-800/80 border border-slate-700/60 text-[11px] text-slate-300 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-semibold text-white">Student Session Active</span>
          </div>

          <button
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 border border-rose-800/50 text-rose-300 hover:text-rose-100 text-xs font-semibold transition-all shadow-xs cursor-pointer disabled:opacity-50"
            title="Sign out securely"
          >
            {isLoggingOut ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-300" />
                <span>Signing Out...</span>
              </>
            ) : (
              <>
                <LogOut className="w-3.5 h-3.5 text-rose-300" />
                <span>Log Out</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* 2. MAIN CONTENT AREA */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Top Header Bar */}
        <header className="h-[70px] min-h-[70px] shrink-0 bg-white/85 backdrop-blur-md border-b border-slate-200/80 px-8 flex items-center justify-between shadow-[0_1px_3px_rgba(0,0,0,0.03)] z-20">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span>Student Portal</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-900 font-semibold capitalize">{activeTab}</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isLoggingOut ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Signing Out...</span>
                </>
              ) : (
                <>
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Log Out</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Dynamic Scrollable Body Content */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          <main className="p-8 max-w-5xl w-full mx-auto flex flex-col items-center text-center justify-center min-h-[calc(100vh-140px)]">
            {/* Under Progress Pill */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-semibold mb-6 shadow-2xs"
            >
              <Clock className="w-3.5 h-3.5 text-amber-600 animate-spin" style={{ animationDuration: '8s' }} />
              <span>Work in Progress — Student Portal v2.0</span>
            </motion.div>

            {/* Hero Visual Icon with Ambient Glow */}
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.4 }}
              className="relative mb-6"
            >
              <div className="absolute inset-0 bg-blue-500/20 rounded-full blur-2xl transform scale-150 pointer-events-none" />
              <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 flex items-center justify-center shadow-xl shadow-blue-500/20 text-white">
                <GraduationCap className="w-10 h-10 sm:w-12 sm:h-12" strokeWidth={1.8} />
              </div>
            </motion.div>

            {/* Headings */}
            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.3 }}
              className="text-3xl sm:text-4xl md:text-5xl font-black text-slate-900 tracking-tight leading-tight max-w-2xl"
            >
              Student Dashboard is{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600">
                Under Progress
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.3 }}
              className="text-sm sm:text-base text-slate-500 mt-4 max-w-xl font-normal leading-relaxed"
            >
              We are currently crafting an institutional student experience for modern schools. The new student window is being finalized with real-time class timetables, attendance analytics, and assignment submissions.
            </motion.p>

            {/* Feature Grid Preview */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.4 }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-10 w-full text-left"
            >
              {upcomingModules.map((m, idx) => {
                const Icon = m.icon;
                return (
                  <div
                    key={idx}
                    className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md transition-shadow flex items-start gap-3.5 group"
                  >
                    <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 tracking-tight">
                        {m.title}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1 leading-normal">
                        {m.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </motion.div>
          </main>
        </div>
      </div>
    </div>
  );
}
