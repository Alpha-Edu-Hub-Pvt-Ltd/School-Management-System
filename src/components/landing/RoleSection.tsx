'use client';

import React, { useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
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

interface CalloutItem {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  positionClass: string;
  pointerDirection: 'left' | 'right';
  delay: number;
}

interface ParallaxDeviceStageProps {
  imgSrc: string;
  imgAlt: string;
  imgWidth: number;
  imgHeight: number;
  isLaptop?: boolean;
  backlightGradient: string;
  sparkleColorClass: string;
  shadowClass: string;
  enterFrom: 'left' | 'right';
  callouts: CalloutItem[];
}

function ParallaxDeviceStage({
  imgSrc,
  imgAlt,
  imgWidth,
  imgHeight,
  isLaptop = false,
  backlightGradient,
  sparkleColorClass,
  shadowClass,
  enterFrom,
  callouts,
}: ParallaxDeviceStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState({ x: 0, y: 0 });
  const [isHovered, setIsHovered] = useState(false);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setCoords({ x, y });
  }, []);

  const handleMouseEnter = useCallback(() => {
    setIsHovered(true);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setIsHovered(false);
    setCoords({ x: 0, y: 0 });
  }, []);

  const rotateY = coords.x * 14;
  const rotateX = -coords.y * 10;
  const translateX = coords.x * 16;
  const translateY = coords.y * 12;

  return (
    <motion.div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      initial={{ opacity: 0, x: enterFrom === 'left' ? -30 : 30 }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true, margin: '-50px' }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
      className="relative w-full flex flex-col items-center justify-center select-none py-6 overflow-visible pointer-events-auto"
      style={{ perspective: '1200px' }}
    >
      {/* LAYER 0: Multi-Spectrum Studio Backlight */}
      <div
        className="absolute top-1/2 left-1/2 w-[380px] sm:w-[460px] h-[380px] sm:h-[460px] rounded-full pointer-events-none transition-transform duration-700 ease-out opacity-85"
        style={{
          background: backlightGradient,
          filter: 'blur(55px)',
          transform: `translate(-50%, -50%) translate(${translateX * 0.7}px, ${translateY * 0.7}px)`,
        }}
      />

      {/* LAYER 1: 4-Point Diamond Sparkle Stars */}
      <div
        className={`absolute top-[10%] right-[12%] pointer-events-none animate-sparkle-1 transition-transform duration-300 ${sparkleColorClass}`}
        style={{
          transform: `translate(${coords.x * 22}px, ${coords.y * 20}px)`,
        }}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 0L14.4 9.6L24 12L14.4 14.4L12 24L9.6 14.4L0 12L9.6 9.6L12 0Z" />
        </svg>
      </div>

      <div
        className={`absolute bottom-[16%] left-[10%] pointer-events-none animate-sparkle-2 transition-transform duration-300 opacity-75 ${sparkleColorClass}`}
        style={{
          transform: `translate(${coords.x * -20}px, ${coords.y * -18}px)`,
        }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 0L14.4 9.6L24 12L14.4 14.4L12 24L9.6 14.4L0 12L9.6 9.6L12 0Z" />
        </svg>
      </div>

      {/* LAYER 2: 3D Gyroscopic Floating Device Assembly */}
      <div
        className="relative flex flex-col items-center transition-transform duration-300 ease-out"
        style={{
          transformStyle: 'preserve-3d',
          transform: `rotateX(${rotateX}deg) rotateY(${rotateY}deg) translate3d(${translateX}px, ${translateY}px, 0) ${
            isHovered ? 'scale(1.03)' : 'scale(1)'
          }`,
        }}
      >
        <div
          className="relative animate-phone-float flex flex-col items-center"
          style={{ transformStyle: 'preserve-3d' }}
        >
          <div
            className="relative drop-shadow-[0_28px_45px_rgba(15,23,42,0.22)] transition-all duration-300"
            style={{ transform: 'translateZ(40px)' }}
          >
            <Image
              src={imgSrc}
              alt={imgAlt}
              width={imgWidth}
              height={imgHeight}
              sizes={isLaptop ? '(max-width: 640px) 100vw, 540px' : '(max-width: 640px) 265px, 300px'}
              className={
                isLaptop
                  ? 'w-full max-w-[490px] sm:max-w-[540px] h-auto object-contain select-none'
                  : 'w-full max-w-[265px] sm:max-w-[300px] h-auto object-contain select-none'
              }
              loading="lazy"
            />
          </div>

          {/* Ground Contact Shadow */}
          <div
            className={`-mt-2 sm:-mt-3 h-5 rounded-full blur-xl opacity-55 transition-all duration-500 pointer-events-none ${
              isLaptop ? 'w-[76%]' : 'w-[58%]'
            } ${shadowClass}`}
          />
        </div>
      </div>

      {/* LAYER 3: Stereoscopic Floating Feature Callouts */}
      {callouts.map((c, idx) => {
        const sign = idx % 2 === 0 ? 1 : -1;
        const chipX = coords.x * 26 * sign;
        const chipY = coords.y * 20 * sign;
        return (
          <motion.div
            key={c.title}
            initial={{ opacity: 0, scale: 0.88, y: 12 }}
            whileInView={{ opacity: 1, scale: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.5, delay: c.delay, ease: [0.22, 1, 0.36, 1] }}
            className={`hidden sm:flex items-center gap-2 z-20 absolute pointer-events-none transition-transform duration-300 ease-out ${c.positionClass}`}
            style={{
              transform: `translate3d(${chipX}px, ${chipY}px, 60px)`,
            }}
          >
            {c.pointerDirection === 'left' && (
              <div className="flex items-center">
                <span className="w-2 h-2 rounded-full bg-current opacity-80 animate-pulse" />
                <span className="w-5 lg:w-7 h-[1.5px] bg-gradient-to-r from-current/70 to-current/15" />
              </div>
            )}

            <div className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-[0_12px_28px_rgba(15,23,42,0.10)]">
              <div className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 bg-slate-50 border border-slate-100">
                {c.icon}
              </div>
              <div className="text-left leading-tight pr-0.5">
                <div className="text-[11px] font-bold text-slate-900 whitespace-nowrap">
                  {c.title}
                </div>
                <div className="text-[9.5px] font-medium text-slate-500 whitespace-nowrap">
                  {c.subtitle}
                </div>
              </div>
            </div>

            {c.pointerDirection === 'right' && (
              <div className="flex items-center">
                <span className="w-5 lg:w-7 h-[1.5px] bg-gradient-to-l from-current/70 to-current/15" />
                <span className="w-2 h-2 rounded-full bg-current opacity-80 animate-pulse" />
              </div>
            )}
          </motion.div>
        );
      })}
    </motion.div>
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
            {/* LEFT: Faculty Mobile App Mockup with Parallax & Feature Callouts */}
            <div className="lg:col-span-6 flex justify-center w-full">
              <ParallaxDeviceStage
                imgSrc="/images/roles/faculty-iphone.png"
                imgAlt="Alpha Edu Hub Faculty Workspace mobile app mockup"
                imgWidth={657}
                imgHeight={1024}
                backlightGradient="radial-gradient(circle at 50% 50%, rgba(16, 185, 129, 0.28) 0%, rgba(20, 184, 166, 0.20) 45%, rgba(52, 211, 153, 0.10) 70%, transparent 85%)"
                sparkleColorClass="text-emerald-400/85"
                shadowClass="bg-emerald-950/35"
                enterFrom="left"
                callouts={[
                  {
                    title: '100% Roll Call',
                    subtitle: '1-Tap Daily Attendance',
                    icon: <CalendarCheck2 className="w-3.5 h-3.5 text-emerald-600" />,
                    positionClass: 'top-8 left-0 lg:-left-2 text-emerald-600',
                    pointerDirection: 'right',
                    delay: 0.15,
                  },
                  {
                    title: 'Instant Marks Entry',
                    subtitle: 'CBSE & ICSE Rubrics',
                    icon: <BookOpen className="w-3.5 h-3.5 text-emerald-600" />,
                    positionClass: 'top-1/2 -translate-y-1/2 right-0 lg:-right-2 text-emerald-600',
                    pointerDirection: 'left',
                    delay: 0.28,
                  },
                  {
                    title: 'Live Broadcasts',
                    subtitle: 'Urgent Faculty Alerts',
                    icon: <Sparkles className="w-3.5 h-3.5 text-emerald-600" />,
                    positionClass: 'bottom-10 left-2 lg:left-4 text-emerald-600',
                    pointerDirection: 'right',
                    delay: 0.4,
                  },
                ]}
              />
            </div>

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

            {/* RIGHT: Executive Suite MacBook Pro Mockup with Parallax & Feature Callouts */}
            <div className="lg:col-span-6 flex justify-center w-full order-1 lg:order-2">
              <ParallaxDeviceStage
                imgSrc="/images/roles/admin-macbook.png"
                imgAlt="Alpha Edu Hub Executive Suite MacBook Pro dashboard mockup"
                imgWidth={1024}
                imgHeight={682}
                isLaptop
                backlightGradient="radial-gradient(circle at 50% 50%, rgba(56, 189, 248, 0.28) 0%, rgba(59, 130, 246, 0.22) 45%, rgba(129, 140, 248, 0.12) 70%, transparent 85%)"
                sparkleColorClass="text-sky-400/85"
                shadowClass="bg-slate-900/40"
                enterFrom="right"
                callouts={[
                  {
                    title: '94.1% Live Attendance',
                    subtitle: 'Real-Time Campus Pulse',
                    icon: <TrendingUp className="w-3.5 h-3.5 text-[#0B72E7]" />,
                    positionClass: 'top-2 left-0 lg:-left-3 text-[#0B72E7]',
                    pointerDirection: 'right',
                    delay: 0.18,
                  },
                  {
                    title: 'Razorpay Fee Sync',
                    subtitle: 'Instant Ledger & Receipts',
                    icon: <CreditCard className="w-3.5 h-3.5 text-[#0B72E7]" />,
                    positionClass: 'top-6 right-0 lg:-right-3 text-[#0B72E7]',
                    pointerDirection: 'left',
                    delay: 0.3,
                  },
                  {
                    title: 'Academic Calendar',
                    subtitle: 'Zero-Clash Scheduling',
                    icon: <Clock className="w-3.5 h-3.5 text-[#0B72E7]" />,
                    positionClass: 'bottom-2 left-4 lg:left-6 text-[#0B72E7]',
                    pointerDirection: 'right',
                    delay: 0.42,
                  },
                ]}
              />
            </div>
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
            {/* LEFT: Student & Parent Portal Mobile App Mockup with Parallax & Feature Callouts */}
            <div className="lg:col-span-6 flex justify-center w-full">
              <ParallaxDeviceStage
                imgSrc="/images/roles/student-iphone.png"
                imgAlt="Alpha Edu Hub Student & Parent Portal mobile app mockup"
                imgWidth={614}
                imgHeight={1024}
                backlightGradient="radial-gradient(circle at 50% 50%, rgba(168, 85, 247, 0.26) 0%, rgba(129, 140, 248, 0.22) 45%, rgba(56, 189, 248, 0.12) 70%, transparent 85%)"
                sparkleColorClass="text-purple-400/85"
                shadowClass="bg-purple-950/35"
                enterFrom="left"
                callouts={[
                  {
                    title: 'Live Attendance',
                    subtitle: 'Instant Parent Alerts',
                    icon: <CheckCircle2 className="w-3.5 h-3.5 text-purple-600" />,
                    positionClass: 'top-8 left-0 lg:-left-2 text-purple-600',
                    pointerDirection: 'right',
                    delay: 0.15,
                  },
                  {
                    title: '1-Click UPI Fees',
                    subtitle: 'Instant PDF Receipts',
                    icon: <CreditCard className="w-3.5 h-3.5 text-purple-600" />,
                    positionClass: 'top-1/2 -translate-y-1/2 right-0 lg:-right-2 text-purple-600',
                    pointerDirection: 'left',
                    delay: 0.28,
                  },
                  {
                    title: 'Digital Report Cards',
                    subtitle: 'Verified Exam Insights',
                    icon: <Award className="w-3.5 h-3.5 text-purple-600" />,
                    positionClass: 'bottom-10 left-2 lg:left-4 text-purple-600',
                    pointerDirection: 'right',
                    delay: 0.4,
                  },
                ]}
              />
            </div>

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