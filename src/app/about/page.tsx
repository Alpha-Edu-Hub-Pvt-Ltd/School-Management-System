import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import Navbar from '@/components/landing/Navbar';
import Footer from '@/components/landing/Footer';
import {
  ShieldCheck,
  Zap,
  GraduationCap,
  HeartHandshake,
  ExternalLink,
  Building2,
  UserCheck,
  CalendarClock,
  ClipboardCheck,
  CreditCard,
  Smartphone,
  FileSpreadsheet,
  Users,
  BookOpen,
  Bell,
  Wallet,
  CheckCircle2,
  ArrowRight,
  Lock,
  Layers,
  Award,
  Sparkles,
  Server,
} from 'lucide-react';

export const metadata: Metadata = {
  title: 'About Alpha Edu Hub — Complete School ERP, Workflow, Features & Leadership',
  description:
    'Discover Alpha Edu Hub, the unified multi-tenant school management ERP built for Indian K-12 institutions. Explore our end-to-end academic workflow, AI timetable scheduling, examination hall seating, isolated Razorpay fee collection, payroll, and mobile apps.',
  keywords: [
    'Alpha Edu Hub',
    'School Management System India',
    'School ERP Software',
    'CBSE ICSE School ERP',
    'Online School Fee Management Razorpay',
    'AI Timetable Generator for Schools',
    'Examination Hall Seating Software',
    'Student Attendance and Payroll Software',
    'Mahammad Bilal Hyder',
  ],
  alternates: {
    canonical: 'https://alphaeduhub.in/about',
  },
  openGraph: {
    title: 'About Alpha Edu Hub — Unified School ERP Operating System',
    description:
      'End-to-end school administration: admissions, universal academic catalogs, AI timetable generation, examination seating & results, isolated Razorpay fee ledgers, faculty payroll, and native mobile apps.',
    url: 'https://alphaeduhub.in/about',
    siteName: 'Alpha Edu Hub',
    type: 'website',
    images: ['/images/dashboard/open_graph_image.png'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'About Alpha Edu Hub — Unified School ERP Platform',
    description:
      'Streamline school administration with AI timetable scheduling, examination orchestration, isolated Razorpay fees, payroll, and native student/teacher apps.',
  },
};

export default function AboutPage() {
  const workflowStages = [
    {
      step: '01',
      title: 'Campus Setup & Academic Catalogs',
      summary:
        'Initialize grades, sections, permanent classroom numbers, universal subjects, and faculty designations from one centralized Academic Settings hub.',
      icon: BookOpen,
      accent: 'text-[#185adb] bg-sky-50 border-sky-200/80',
    },
    {
      step: '02',
      title: 'Zero-Friction Student & Faculty Onboarding',
      summary:
        'Onboard students and teachers individually or in batches with auto-sequenced registration IDs, hashed credentials, and automated email delivery.',
      icon: Users,
      accent: 'text-emerald-700 bg-emerald-50 border-emerald-200/80',
    },
    {
      step: '03',
      title: 'AI Timetable & Daily Operations',
      summary:
        'Run preflight-audited timetable generation respecting Roman grade subject qualifications, teacher limits, working days, and live leave registers.',
      icon: CalendarClock,
      accent: 'text-indigo-700 bg-indigo-50 border-indigo-200/80',
    },
    {
      step: '04',
      title: 'Examinations, Seating & Report Cards',
      summary:
        'Schedule exam papers, assign conflict-free invigilators, plan alternate-class hall seating grids, moderate marks, and publish branded PDF report cards.',
      icon: ClipboardCheck,
      accent: 'text-amber-700 bg-amber-50 border-amber-200/80',
    },
    {
      step: '05',
      title: 'Fee Ledgers, Razorpay & Payroll',
      summary:
        'Sync class fee structures to student ledgers, accept office or mobile Razorpay payments settled directly to the school account, and disburse monthly payroll.',
      icon: CreditCard,
      accent: 'text-rose-700 bg-rose-50 border-rose-200/80',
    },
    {
      step: '06',
      title: 'Mobile Sync & Campus Communication',
      summary:
        'Keep students and teachers connected via the native stu-Teach app with offline attendance/lesson sync, private homeroom messaging, and push alerts.',
      icon: Smartphone,
      accent: 'text-cyan-700 bg-cyan-50 border-cyan-200/80',
    },
  ];

  const deliverables = [
    {
      title: 'Academic & Class Command Center',
      description:
        'Manage grade-section rosters, homeroom teachers, permanent classrooms, custom Excel/PDF exports with configurable columns, and live child performance metrics.',
      icon: Layers,
    },
    {
      title: 'AI Timetable Engine & Preflight Audit',
      description:
        'Detect ghost sections, unassigned subjects, and grade mismatches before generating clash-free Monday–Saturday timetables with draft/publish versioning.',
      icon: Sparkles,
    },
    {
      title: 'Complete Examination Studio',
      description:
        'End-to-end exam datesheets, room capacity management, alternate-row hall seating allocation, teacher duty alerts, and moderated marks matrices.',
      icon: Award,
    },
    {
      title: 'Isolated Fee Engine & Razorpay',
      description:
        'Class-wise fee structures automatically linked to student ledgers, atomic receipt generation, and AES-256-GCM encrypted per-institution Razorpay keys.',
      icon: CreditCard,
    },
    {
      title: 'Faculty Payroll & Duty Roster',
      description:
        'Automated monthly salary slip generation with earnings/deductions breakdowns, transaction references, and persisted campus supervision duty tracking.',
      icon: Wallet,
    },
    {
      title: 'Persisted Attendance & Leave Workflows',
      description:
        'Daily student attendance upserts synced from both admin web and teacher mobile offline queues, paired with faculty/student leave approval notifications.',
      icon: CheckCircle2,
    },
    {
      title: 'Targeted Notices, Banners & Calendar',
      description:
        'Publish role-targeted circulars and home screen banner announcements alongside a dedicated institutional academic calendar and deep-linked push alerts.',
      icon: Bell,
    },
    {
      title: 'Dedicated Student & Faculty Mobile App',
      description:
        'Native iOS and Android experience featuring digital IDs, branded PDF admit cards/receipts/salary slips, timetables, homework, and private homeroom DM.',
      icon: Smartphone,
    },
  ];

  const comparisonRows = [
    {
      dimension: 'Data Architecture & Security',
      legacy: 'Shared flat tables, weak password handling, or single-tenant desktop installs.',
      alpha: 'Strict multi-tenant PostgreSQL isolation, RBAC guards, Redis session revocation, and encrypted per-school payment vaults.',
    },
    {
      dimension: 'Fee Collection & Settlement',
      legacy: 'Manual cashbooks or pooled third-party gateways that delay school settlement.',
      alpha: 'Direct school Razorpay integration with server-only encrypted keys, atomic receipt ledgers, and instant student ledger sync.',
    },
    {
      dimension: 'Timetable & Exam Conduct',
      legacy: 'Spreadsheet copy-pasting causing teacher clashes and missing seating plans.',
      alpha: 'Preflight-audited AI scheduler, grade-specific teacher subject matrices, and visual desk-by-desk exam hall seating.',
    },
    {
      dimension: 'Mobile & Offline Reliability',
      legacy: 'Slow mobile browser wrappers that break on poor campus Wi-Fi.',
      alpha: 'Native Expo/React Native app with offline attendance & lesson log queues and deep-linked push notifications.',
    },
    {
      dimension: 'Exports & Institutional Branding',
      legacy: 'Rigid PDF templates with fixed columns and generic third-party logos.',
      alpha: 'Custom Excel/PDF Roster & Results Builder with empty task columns and school-branded PDF receipts, admit cards, and report cards.',
    },
  ];

  const whyChooseUs = [
    {
      title: 'Built Specifically for Indian K-12 Boards',
      description:
        'Native support for CBSE, ICSE, and State Board grade structures (Pre-Primary through Class 12), Roman subject tiers, and INR accounting.',
      icon: GraduationCap,
      color: 'text-[#185adb] bg-sky-50',
    },
    {
      title: 'Zero Data Silos Across Modules',
      description:
        'A change in Academic Settings, Class Fees, or Student Enrollment immediately propagates across Rosters, Fees, Exams, and Mobile Bundles.',
      icon: Server,
      color: 'text-emerald-600 bg-emerald-50',
    },
    {
      title: 'Bank-Grade Privacy & Auditability',
      description:
        'Role-isolated portals, verified OTP password resets, strict private homeroom messaging RLS, and tamper-evident security audit logs.',
      icon: Lock,
      color: 'text-indigo-600 bg-indigo-50',
    },
    {
      title: 'Rapid Campus Onboarding',
      description:
        'Configure classes, onboard faculty and students in bulk, dispatch credentials via email, and go live without weeks of IT consulting.',
      icon: Zap,
      color: 'text-amber-600 bg-amber-50',
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    name: 'About Alpha Edu Hub',
    url: 'https://alphaeduhub.in/about',
    description:
      'Alpha Edu Hub is a unified multi-tenant school management ERP platform engineered for K-12 institutions in India.',
    mainEntity: {
      '@type': 'Organization',
      name: 'Alpha Edu Hub',
      url: 'https://alphaeduhub.in',
      founder: {
        '@type': 'Person',
        name: 'Mahammad Bilal Hyder',
        sameAs: 'https://www.linkedin.com/in/mahammad-bilal-hyder-493295356/',
      },
      sameAs: ['https://www.linkedin.com/company/143961171/'],
      contactPoint: {
        '@type': 'ContactPoint',
        email: 'support@alphaeduhub.in',
        telephone: '+91-8277300451',
        contactType: 'customer support',
      },
    },
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col font-sans selection:bg-sky-100 selection:text-slate-900">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <Navbar />

      <main className="flex-1 bg-[#f8fbff]">
        {/* 1. HERO / VISION SECTION */}
        <section className="pt-14 pb-12 sm:pt-20 sm:pb-16 border-b border-slate-200/70 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-4xl mx-auto space-y-5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sky-50 border border-sky-200/80 text-[#185adb] text-xs font-semibold uppercase tracking-wider">
                <HeartHandshake className="w-3.5 h-3.5" />
                <span>About Alpha Edu Hub</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-bold text-slate-900 tracking-tight leading-[1.15]">
                The Unified Operating System for{' '}
                <span className="text-[#185adb]">Modern Indian Schools</span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-3xl mx-auto">
                Alpha Edu Hub is an enterprise-grade, multi-tenant School Management ERP and native mobile ecosystem engineered to replace fragmented spreadsheets, manual fee registers, and disconnected communication tools with a single verifiable cloud platform.
              </p>

              <div className="pt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-4xl mx-auto text-left">
                {[
                  { label: 'Architecture', value: 'Multi-Tenant Cloud' },
                  { label: 'Curriculum Fit', value: 'CBSE, ICSE & State' },
                  { label: 'Platforms', value: 'Web + iOS & Android' },
                  { label: 'Payments', value: 'Isolated Razorpay' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80"
                  >
                    <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider block">
                      {stat.label}
                    </span>
                    <span className="text-sm font-semibold text-slate-900 mt-1 block">
                      {stat.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 2. WHY WE BUILT ALPHA EDU HUB */}
        <section className="py-14 sm:py-18">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-7 bg-white rounded-3xl p-7 sm:p-9 border border-slate-200/90 space-y-4">
                <span className="text-xs font-semibold text-[#185adb] uppercase tracking-wider block">
                  Our Purpose
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                  Why We Built Alpha Edu Hub
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  Most schools still juggle separate tools for admissions, attendance registers, Excel marksheets, manual fee receipts, and WhatsApp broadcast groups. Every disconnected spreadsheet introduces human error, delays parent communication, and burdens teachers with repetitive administrative work.
                </p>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  Alpha Edu Hub unifies the entire institutional lifecycle inside one database-backed architecture. When an administrator defines a class fee structure, updates a universal subject catalog, or publishes an examination seating plan, student ledgers, teacher timetables, and mobile app screens update automatically in real time.
                </p>
              </div>

              <div className="lg:col-span-5 bg-white rounded-3xl p-7 sm:p-9 border border-slate-200/90 space-y-5">
                <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
                  Three Foundational Pillars
                </h3>
                {[
                  {
                    num: '01',
                    title: 'Unified Campus Data Model',
                    desc: 'One canonical record for every student, faculty member, class, subject, and financial receipt across web and mobile.',
                    tone: 'bg-sky-50 text-[#185adb] border-sky-200',
                  },
                  {
                    num: '02',
                    title: 'Automated Institutional Workflows',
                    desc: 'AI-assisted timetable drafting, bulk credential dispatch, atomic fee receipts, and one-click Excel/PDF reporting.',
                    tone: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                  },
                  {
                    num: '03',
                    title: 'Strict Tenant & Financial Isolation',
                    desc: 'Every school operates in its own logically isolated tenant boundary with encrypted payment credentials and full audit trails.',
                    tone: 'bg-slate-100 text-slate-800 border-slate-200',
                  },
                ].map((item) => (
                  <div key={item.num} className="flex items-start gap-3.5">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center font-bold text-xs shrink-0 ${item.tone}`}
                    >
                      {item.num}
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed mt-0.5">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 3. END-TO-END WORKFLOW */}
        <section className="py-14 sm:py-18 bg-white border-y border-slate-200/70">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-10">
              <span className="text-xs font-semibold text-[#185adb] uppercase tracking-wider block mb-1.5">
                How It Works
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                End-to-End School Operations Workflow
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Designed around the real academic calendar of a school—from initial class setup to daily attendance, examinations, fee collection, and parent reporting.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {workflowStages.map((stage) => {
                const Icon = stage.icon;
                return (
                  <article
                    key={stage.step}
                    className="rounded-2xl border border-slate-200/90 bg-[#fcfdff] p-6 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${stage.accent}`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-mono font-bold text-slate-400">
                          STEP {stage.step}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900">{stage.title}</h3>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {stage.summary}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. WHAT WE DELIVER — MAJOR FEATURES */}
        <section className="py-14 sm:py-18">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div className="max-w-2xl">
                <span className="text-xs font-semibold text-[#185adb] uppercase tracking-wider block mb-1.5">
                  What We Deliver
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                  Comprehensive Platform Modules
                </h2>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Every administrative, academic, financial, and communication workflow integrated natively without third-party plugins.
                </p>
              </div>
              <Link
                href="/features"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#185adb] hover:underline shrink-0"
              >
                <span>Explore Full Feature Specifications</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {deliverables.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="bg-white rounded-2xl p-6 border border-slate-200/90 space-y-3"
                  >
                    <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-100 text-[#185adb] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 leading-snug">{item.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 5. WHY WE ARE BETTER & WHY CHOOSE US */}
        <section className="py-14 sm:py-18 bg-white border-y border-slate-200/70">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl">
              <span className="text-xs font-semibold text-[#185adb] uppercase tracking-wider block mb-1.5">
                Competitive Advantage
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Why Alpha Edu Hub Outperforms Legacy School ERPs
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Purpose-built cloud engineering eliminates the maintenance overhead, security gaps, and manual reconciliation of traditional school software.
              </p>
            </div>

            {/* Comparison Table Container */}
            <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-3.5 px-5 w-1/4">Capability</th>
                      <th className="py-3.5 px-5 w-3/8">Traditional / Legacy ERPs</th>
                      <th className="py-3.5 px-5 w-3/8 text-[#185adb]">Alpha Edu Hub Platform</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {comparisonRows.map((row) => (
                      <tr key={row.dimension} className="hover:bg-slate-50/50">
                        <td className="py-4 px-5 font-semibold text-slate-900 align-top">
                          {row.dimension}
                        </td>
                        <td className="py-4 px-5 text-slate-500 align-top leading-relaxed">
                          {row.legacy}
                        </td>
                        <td className="py-4 px-5 text-slate-800 font-medium align-top leading-relaxed">
                          <div className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{row.alpha}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Why Choose Us Grid */}
            <div>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-5">
                Why Institutions Choose Alpha Edu Hub
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {whyChooseUs.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="rounded-2xl border border-slate-200/90 bg-[#fcfdff] p-5 space-y-3"
                    >
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${item.color}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 6. LEADERSHIP & COMPANY PROFILE */}
        <section className="py-14 sm:py-18">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="bg-white rounded-3xl p-8 sm:p-11 border border-slate-200/90">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-8 space-y-4">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-200/80 text-[#185adb] text-xs font-semibold uppercase tracking-wider">
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Leadership &amp; Origins</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                    Founded by Mahammad Bilal Hyder
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                    Alpha Edu Hub was founded by <strong>Mahammad Bilal Hyder</strong> with the mission of modernizing K-12 education infrastructure across India. Recognizing the daily friction of manual record-keeping and outdated desktop tools, he architected Alpha Edu Hub as a cloud-native, web-and-mobile platform designed for principals, campus administrators, teachers, students, and parents.
                  </p>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                    Today, Alpha Edu Hub delivers continuous product engineering across multi-tenant cloud infrastructure, automated examination and timetable engines, direct school payment settlement, and dedicated board compliance for CBSE, ICSE, and State Board institutions.
                  </p>

                  <div className="pt-2 flex flex-wrap gap-3 items-center">
                    <a
                      href="https://www.linkedin.com/in/mahammad-bilal-hyder-493295356/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <span>Mahammad Bilal Hyder on LinkedIn</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <a
                      href="https://www.linkedin.com/company/143961171/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-50 text-[#185adb] border border-sky-200 hover:bg-sky-100 text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>Alpha Edu Hub LinkedIn</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                <div className="lg:col-span-4 bg-slate-50/80 rounded-2xl p-6 border border-slate-200 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#185adb] text-white flex items-center justify-center font-bold text-base">
                      AEH
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Alpha Edu Hub</h3>
                      <p className="text-xs text-slate-500">Educational SaaS Platform</p>
                    </div>
                  </div>
                  <div className="space-y-2.5 pt-3 border-t border-slate-200 text-xs text-slate-600">
                    <div className="flex justify-between gap-2 py-0.5">
                      <span className="text-slate-400">Website</span>
                      <span className="font-semibold text-slate-900">alphaeduhub.in</span>
                    </div>
                    <div className="flex justify-between gap-2 py-0.5">
                      <span className="text-slate-400">Founder</span>
                      <span className="font-semibold text-slate-900">Mahammad Bilal Hyder</span>
                    </div>
                    <div className="flex justify-between gap-2 py-0.5">
                      <span className="text-slate-400">Phone</span>
                      <span className="font-semibold text-slate-900 text-right">+91 82773 00451 / +91 98454 88621</span>
                    </div>
                    <div className="flex justify-between gap-2 py-0.5">
                      <span className="text-slate-400">Support</span>
                      <a href="mailto:support@alphaeduhub.in" className="font-semibold text-[#185adb] hover:underline">
                        support@alphaeduhub.in
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 7. CTA STRIP */}
        <section className="pb-16">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="bg-slate-900 rounded-3xl p-8 sm:p-11 text-white flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <div className="inline-flex items-center gap-1.5 text-sky-400 text-xs font-semibold uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Ready for Production Deployment</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                  Modernize Your Institution with Alpha Edu Hub
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Schedule an onboarding walkthrough or launch your school workspace with full academic, financial, and mobile synchronization.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link
                  href="/register/institution"
                  className="px-5 py-3 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold text-sm transition-colors inline-flex items-center gap-2"
                >
                  <span>Register Institution</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/register/institution?tab=schedule#register-section"
                  className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/15 font-semibold text-sm transition-colors"
                >
                  Schedule Meeting
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
