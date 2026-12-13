'use client';

import React from 'react';
import { ShieldCheck, School, TrendingUp, CheckCircle2 } from 'lucide-react';
import { motion } from 'framer-motion';

export interface CommunityStatsProps {
  schools?: number | null;
  students?: number | null;
  attendance?: number | null;
  uptime?: string | null;
}

function formatStatNumber(num?: number | null): string {
  if (num === undefined || num === null || !Number.isFinite(num)) return '—';
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return num.toLocaleString();
}

export default function CommunitySection({ stats }: { stats?: CommunityStatsProps }) {
  const statItems = [
    { value: formatStatNumber(stats?.schools), label: 'Partner Schools', caption: 'Active institutions in the database', icon: School },
    { value: formatStatNumber(stats?.students), label: 'Students Managed', caption: 'Student records in the database', icon: TrendingUp },
    { value: formatStatNumber(stats?.attendance), label: 'Attendance Records', caption: 'Attendance records in the database', icon: CheckCircle2 },
    { value: stats?.uptime ?? '—', label: 'Platform Uptime', caption: 'Unavailable without persisted uptime monitoring', icon: ShieldCheck },
  ];

  return (
    <section className="relative py-16 sm:py-20 lg:py-24 bg-white overflow-hidden">
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-50px' }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="relative overflow-hidden rounded-3xl sm:rounded-[36px] bg-gradient-to-br from-[#0B1536] via-[#0E204E] to-[#0A1A3D] text-white p-7 sm:p-12 lg:p-16 shadow-[0_25px_60px_rgba(11,21,54,0.18)] border border-blue-900/40"
        >
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-[12px] font-bold text-cyan-300 tracking-wide mb-5">
              PLATFORM STATISTICS
            </div>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-white tracking-tight leading-[1.15]">
              Building Resilient<br />
              <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-blue-300 bg-clip-text text-transparent">
                Institutional Ecosystems
              </span>
            </h2>
            <p className="mt-4 text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
              Connecting educators, administrators, students, and parents through a unified academic platform.
            </p>
            <div className="mt-8 sm:mt-10 grid grid-cols-2 gap-4 sm:gap-5">
              {statItems.map((stat, idx) => {
                const Icon = stat.icon;
                return (
                  <motion.div
                    key={stat.label}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.45, delay: 0.08 * idx }}
                    className="p-4 sm:p-5 rounded-2xl bg-white/[0.06] border border-white/10"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight font-mono">{stat.value}</span>
                      <div className="w-8 h-8 rounded-lg bg-cyan-400/10 border border-cyan-400/20 flex items-center justify-center text-cyan-300">
                        <Icon className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="mt-2 text-sm font-bold text-slate-100 leading-snug">{stat.label}</div>
                    <div className="mt-0.5 text-xs text-slate-400 font-medium">{stat.caption}</div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
