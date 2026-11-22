'use client';

import React from 'react';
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
} from 'lucide-react';
import { motion } from 'framer-motion';

export default function NewStudentPage() {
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
    <div className="min-h-screen bg-[#F8FAFD] flex flex-col justify-between text-slate-800">
      {/* Top Bar */}
      <header className="h-16 border-b border-slate-200/80 bg-white/80 backdrop-blur-md px-6 sm:px-12 flex items-center justify-between sticky top-0 z-30">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white font-black text-sm shadow-sm group-hover:scale-105 transition-transform">
            α
          </div>
          <span className="font-extrabold text-slate-900 tracking-tight text-base sm:text-lg">
            Alpha Edu Hub
          </span>
        </Link>

        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Login</span>
          </Link>
          <Link
            href="/institution"
            className="hidden sm:inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-xs hover:shadow transition-all"
          >
            <span>Open Admin Portal</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl mx-auto w-full px-6 py-12 sm:py-16 flex flex-col items-center text-center justify-center">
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

        {/* CTA Buttons */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4, duration: 0.3 }}
          className="mt-10 flex flex-wrap items-center justify-center gap-3"
        >
          <Link
            href="/login"
            className="px-6 py-2.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs sm:text-sm shadow-2xs hover:shadow-xs transition-all flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Switch to Another Demo Account</span>
          </Link>
          <Link
            href="/institution"
            className="px-6 py-2.5 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold text-xs sm:text-sm shadow-md shadow-blue-500/20 hover:shadow-lg hover:shadow-blue-500/30 transition-all flex items-center gap-2 cursor-pointer"
          >
            <span>Preview Institutional Admin</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </motion.div>
      </main>

      {/* Footer */}
      <footer className="py-6 border-t border-slate-200/80 text-center text-xs text-slate-400">
        <p>© 2026 Alpha Edu Hub — Institutional Educational Infrastructure</p>
      </footer>
    </div>
  );
}
