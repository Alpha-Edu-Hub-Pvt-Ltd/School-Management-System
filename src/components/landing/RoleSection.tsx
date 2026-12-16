'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ShieldCheck,
  GraduationCap,
  Users,
  CheckCircle2,
  ArrowRight,
  TrendingUp,
  CreditCard,
  Clock,
  BookOpen,
  Award,
  Sparkles,
  CalendarCheck2,
  FileCheck,
  Lock,
  Layers,
  ChevronRight,
  Check,
} from 'lucide-react';
import { TORN_PAPER_VARIANTS } from './torn-paper-paths';

interface TornPaperStripProps {
  variantIndex: 1 | 2 | 3;
  bgGradient: string;
  glowColor: string;
  glowPosition: 'left' | 'right';
  children: React.ReactNode;
}

function TornPaperStrip({
  variantIndex,
  bgGradient,
  glowColor,
  glowPosition,
  children,
}: TornPaperStripProps) {
  const variant = TORN_PAPER_VARIANTS[variantIndex];

  return (
    <div className={`relative w-full ${bgGradient} overflow-hidden my-5 sm:my-8`}>
      {/* Top Torn Paper Edge (White paper tearing into the colored strip with realistic drop-shadow) */}
      <div className="absolute top-0 inset-x-0 w-full overflow-hidden pointer-events-none z-20 -translate-y-[1px]">
        <svg
          viewBox="0 0 1440 48"
          preserveAspectRatio="none"
          className="w-full h-8 sm:h-12 lg:h-14 block"
          style={{
            filter:
              'drop-shadow(0 10px 14px rgba(0, 0, 0, 0.08)) drop-shadow(0 3px 5px rgba(0, 0, 0, 0.04))',
          }}
        >
          <path d={variant.topPath} fill="#ffffff" />
          <path d={variant.linePath} fill="none" stroke="rgba(255, 255, 255, 0.95)" strokeWidth="1.5" />
          <path d={variant.linePath} fill="none" stroke="rgba(0, 0, 0, 0.06)" strokeWidth="0.8" />
        </svg>
      </div>

      {/* Subtle theme ambient glow */}
      <div
        className={`absolute top-1/2 -translate-y-1/2 w-[480px] h-[480px] ${glowColor} rounded-full blur-3xl pointer-events-none -z-0 ${
          glowPosition === 'left' ? '-left-20' : '-right-20'
        }`}
      />

      {/* Inner Content Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 lg:py-24 relative z-10">
        {children}
      </div>

      {/* Bottom Torn Paper Edge (White paper tearing into the colored strip with upward drop-shadow) */}
      <div className="absolute bottom-0 inset-x-0 w-full overflow-hidden pointer-events-none z-20 translate-y-[1px]">
        <svg
          viewBox="0 0 1440 48"
          preserveAspectRatio="none"
          className="w-full h-8 sm:h-12 lg:h-14 block"
          style={{
            filter:
              'drop-shadow(0 -10px 14px rgba(0, 0, 0, 0.08)) drop-shadow(0 -3px 5px rgba(0, 0, 0, 0.04))',
          }}
        >
          <path d={variant.botPath} fill="#ffffff" />
          <path d={variant.linePath} fill="none" stroke="rgba(255, 255, 255, 0.95)" strokeWidth="1.5" />
          <path d={variant.linePath} fill="none" stroke="rgba(0, 0, 0, 0.06)" strokeWidth="0.8" />
        </svg>
      </div>
    </div>
  );
}

export default function RoleSection() {
  return (
    <section
      id="modules"
      suppressHydrationWarning
      className="relative pt-4 sm:pt-6 lg:pt-8 pb-16 sm:pb-24 bg-white overflow-hidden"
    >
      {/* ─── SECTION HEADER (Clean on White Canvas) ─── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 mb-8 sm:mb-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-40px' }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="text-center max-w-3xl mx-auto"
        >
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200/80 text-[#0B72E7] text-xs font-bold uppercase tracking-wider mb-3.5 shadow-2xs">
            <Sparkles className="w-3.5 h-3.5 text-[#0B72E7]" />
            <span>ROLE-BASED PLATFORM ARCHITECTURE</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-black text-[#0A1344] tracking-[-0.03em] leading-tight">
            Designed for
            <span className="block text-[#0B72E7] mt-1">Everyone in Your School</span>
          </h2>
        </motion.div>
      </div>

      {/* ─── 3 PAPER STRIP BLOCKS IN THEME COLOURS (GAMMA / TORN PAPER STYLE) ─── */}
      <div className="space-y-4 sm:space-y-6">
        {/* =========================================================================
            BLOCK 1: FACULTY & TEACHERS (EMERALD / MINT PAPER STRIP)
           ========================================================================= */}
        <TornPaperStrip
          variantIndex={1}
          bgGradient="bg-gradient-to-b from-[#eaf8f1] via-[#edfcf5] to-[#e6f7ef]"
          glowColor="bg-emerald-200/40"
          glowPosition="left"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
            {/* LEFT: Faculty Mobile App Mockup */}
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: '-50px' }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 flex justify-center w-full"
            >
              <img
                src="/images/roles/faculty-iphone.png"
                alt="Alpha Edu Hub Faculty Workspace mobile app mockup"
                className="w-full max-w-[300px] sm:max-w-[330px] h-auto object-contain drop-shadow-[0_24px_44px_rgba(16,185,129,0.22)] select-none"
                loading="lazy"
              />
            </motion.div>

            {/* RIGHT: Description & Copy */}
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: '-50px' }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 flex flex-col justify-center text-left"
            >
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-xs font-bold uppercase tracking-wider mb-3.5 shadow-2xs w-fit">
                <Users className="w-3.5 h-3.5 text-emerald-700" />
                <span>FACULTY COMMAND DESK</span>
              </div>

              <h3 className="text-2xl sm:text-3xl lg:text-[34px] font-black text-[#0A1344] tracking-tight leading-tight">
                Empowering educators with effortless 10-second workflows.
              </h3>

              {/* Feature Checklist with Icons */}
              <div className="mt-5 space-y-2.5">
                <div className="flex items-start gap-3">
                  <div className="w-5 h-5 rounded-md bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-slate-800">1-Tap Roll Call & Daily Attendance:</span>
                    <span className="text-xs sm:text-sm text-slate-600 ml-1 font-normal">
                      Instant WhatsApp and SMS absentee alerts sent to parents automatically.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-5 h-5 rounded-md bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-slate-800">Scholastic Gradebook & Marks Entry:</span>
                    <span className="text-xs sm:text-sm text-slate-600 ml-1 font-normal">
                      Pre-formatted CBSE, ICSE, and state rubrics with 1-click report generation.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-5 h-5 rounded-md bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-slate-800">Conflict-Free Timetable & Substitutions:</span>
                    <span className="text-xs sm:text-sm text-slate-600 ml-1 font-normal">
                      AI reassignment prevents clashes when teachers apply for emergency leave.
                    </span>
                  </div>
                </div>
              </div>

              {/* CTA Button */}
              <div className="mt-6 pt-1">
                <Link
                  href="/login?role=teacher"
                  className="inline-flex items-center gap-2 px-6 py-3 text-xs sm:text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 rounded-xl shadow-[0_4px_16px_rgba(16,185,129,0.3)] hover:shadow-[0_6px_22px_rgba(16,185,129,0.4)] transition-all duration-200 transform hover:-translate-y-0.5"
                >
                  <span>Launch Teacher Demo</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </motion.div>
          </div>
        </TornPaperStrip>

        {/* =========================================================================
            BLOCK 2: ADMINISTRATORS (COBALT / SKY BLUE PAPER STRIP)
           ========================================================================= */}
        <TornPaperStrip
          variantIndex={2}
          bgGradient="bg-gradient-to-b from-[#eaf2ff] via-[#eff6ff] to-[#e6f0fe]"
          glowColor="bg-blue-200/40"
          glowPosition="right"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
            {/* LEFT: Description & Copy */}
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: '-50px' }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 flex flex-col justify-center text-left order-2 lg:order-1"
            >
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100/90 text-[#0B72E7] border border-blue-300/80 text-xs font-bold uppercase tracking-wider mb-3.5 shadow-2xs w-fit">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0B72E7]" />
                <span>EXECUTIVE GOVERNANCE</span>
              </div>

              <h3 className="text-2xl sm:text-3xl lg:text-[34px] font-black text-[#0A1344] tracking-tight leading-tight">
                Complete institutional control across every branch &amp; rupee.
              </h3>

              {/* Feature Checklist with Icons */}
              <div className="mt-5 space-y-2.5">
                <div className="flex items-start gap-3">
                  <div className="w-5 h-5 rounded-md bg-[#0B72E7] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-slate-800">Automated Fee Invoicing &amp; UPI Gateways:</span>
                    <span className="text-xs sm:text-sm text-slate-600 ml-1 font-normal">
                      Automate fee collection schedules, overdue alerts, and instant receipt generation.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-5 h-5 rounded-md bg-[#0B72E7] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-slate-800">Multi-Branch &amp; Section Structuring:</span>
                    <span className="text-xs sm:text-sm text-slate-600 ml-1 font-normal">
                      Manage branch allocations, section capacities, student promotions, and archiving.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-5 h-5 rounded-md bg-[#0B72E7] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-slate-800">Staff Roster &amp; Biometric Attendance:</span>
                    <span className="text-xs sm:text-sm text-slate-600 ml-1 font-normal">
                      Real-time sync with fingerprint/RFID devices with automated leave balancing.
                    </span>
                  </div>
                </div>
              </div>

              {/* CTA Button */}
              <div className="mt-6 pt-1">
                <Link
                  href="/login?role=admin"
                  className="inline-flex items-center gap-2 px-6 py-3 text-xs sm:text-sm font-bold text-white bg-[#0B72E7] hover:bg-blue-600 active:bg-blue-700 rounded-xl shadow-[0_4px_16px_rgba(11,114,231,0.3)] hover:shadow-[0_6px_22px_rgba(11,114,231,0.4)] transition-all duration-200 transform hover:-translate-y-0.5"
                >
                  <span>Launch Administrator Demo</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </motion.div>

            {/* RIGHT: Executive Suite MacBook Pro Mockup */}
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: '-50px' }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 flex justify-center w-full order-1 lg:order-2"
            >
              <img
                src="/images/roles/admin-macbook.png"
                alt="Alpha Edu Hub Executive Suite MacBook Pro dashboard mockup"
                className="w-full max-w-[540px] sm:max-w-[580px] h-auto object-contain drop-shadow-[0_24px_44px_rgba(11,114,231,0.20)] select-none"
                loading="lazy"
              />
            </motion.div>
          </div>
        </TornPaperStrip>

        {/* =========================================================================
            BLOCK 3: STUDENTS & PARENTS (VIOLET / PURPLE PAPER STRIP)
           ========================================================================= */}
        <TornPaperStrip
          variantIndex={3}
          bgGradient="bg-gradient-to-b from-[#f4effe] via-[#f8f3ff] to-[#f1eafd]"
          glowColor="bg-purple-200/40"
          glowPosition="left"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
            {/* LEFT: Student & Parent Portal Mobile App Mockup */}
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: '-50px' }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 flex justify-center w-full"
            >
              <img
                src="/images/roles/student-iphone.png"
                alt="Alpha Edu Hub Student & Parent Portal mobile app mockup"
                className="w-full max-w-[300px] sm:max-w-[330px] h-auto object-contain drop-shadow-[0_24px_44px_rgba(147,51,234,0.22)] select-none"
                loading="lazy"
              />
            </motion.div>

            {/* RIGHT: Description & Copy */}
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: '-50px' }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 flex flex-col justify-center text-left"
            >
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100/90 text-purple-800 border border-purple-300/80 text-xs font-bold uppercase tracking-wider mb-3.5 shadow-2xs w-fit">
                <GraduationCap className="w-3.5 h-3.5 text-purple-700" />
                <span>STUDENT &amp; PARENT HUB</span>
              </div>

              <h3 className="text-2xl sm:text-3xl lg:text-[34px] font-black text-[#0A1344] tracking-tight leading-tight">
                Transparent academic clarity and peace of mind for families.
              </h3>

              {/* Feature Checklist with Icons */}
              <div className="mt-5 space-y-2.5">
                <div className="flex items-start gap-3">
                  <div className="w-5 h-5 rounded-md bg-purple-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-slate-800">Live Attendance Records &amp; Leave Desk:</span>
                    <span className="text-xs sm:text-sm text-slate-600 ml-1 font-normal">
                      Submit student medical leave notes digitally and monitor attendance trends.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-5 h-5 rounded-md bg-purple-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-slate-800">Digital Report Cards &amp; Grade Insights:</span>
                    <span className="text-xs sm:text-sm text-slate-600 ml-1 font-normal">
                      Download printable PDF report cards with class rankings and teacher feedback.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-5 h-5 rounded-md bg-purple-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-slate-800">Instant Online Fee Payments &amp; Slips:</span>
                    <span className="text-xs sm:text-sm text-slate-600 ml-1 font-normal">
                      Pay via UPI, credit/debit card, or net banking and save receipts instantly.
                    </span>
                  </div>
                </div>
              </div>

              {/* CTA Button */}
              <div className="mt-6 pt-1">
                <Link
                  href="/login?role=student"
                  className="inline-flex items-center gap-2 px-6 py-3 text-xs sm:text-sm font-bold text-white bg-purple-600 hover:bg-purple-700 active:bg-purple-800 rounded-xl shadow-[0_4px_16px_rgba(147,51,234,0.3)] hover:shadow-[0_6px_22px_rgba(147,51,234,0.4)] transition-all duration-200 transform hover:-translate-y-0.5"
                >
                  <span>Launch Student &amp; Parent Demo</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </motion.div>
          </div>
        </TornPaperStrip>
      </div>
    </section>
  );
}