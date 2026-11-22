'use client';

import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StatCardProps {
  icon: LucideIcon | string;
  iconBgColor: string;
  iconTextColor: string;
  value: string | number;
  label: string;
  trend: string;
  isPositive?: boolean;
}

export const StatCard: React.FC<StatCardProps> = ({
  icon: Icon,
  iconBgColor,
  iconTextColor,
  value,
  label,
  trend,
}) => {
  return (
    <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/70 shadow-2xs hover:shadow-md hover:border-slate-300/80 transition-all duration-200 flex flex-col justify-between relative group overflow-hidden">
      {/* Subtle Ambient Corner Glow */}
      <div
        className={cn(
          'absolute -right-6 -top-6 w-20 h-20 rounded-full blur-2xl opacity-40 group-hover:opacity-60 transition-opacity pointer-events-none',
          iconBgColor
        )}
      />

      {/* Top Row: Icon + Trend Badge */}
      <div className="flex items-center justify-between relative z-10">
        <div
          className={cn(
            'w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 shadow-2xs',
            iconBgColor,
            iconTextColor
          )}
        >
          {typeof Icon === 'string' ? (
            <span className="text-lg font-bold leading-none">{Icon}</span>
          ) : (
            <Icon className="w-5 h-5" />
          )}
        </div>

        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60 shadow-2xs">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          {trend}
        </span>
      </div>

      {/* Bottom Content: Value + Label */}
      <div className="mt-3.5 relative z-10">
        <h3 className="text-2xl font-bold text-slate-900 tracking-tight leading-tight">
          {value}
        </h3>
        <p className="text-xs text-slate-500 font-medium mt-1 truncate">{label}</p>
      </div>
    </div>
  );
};
