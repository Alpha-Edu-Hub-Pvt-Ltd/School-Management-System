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
    <div className="bg-white/95 rounded-2xl p-5 border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300/70 transition-all duration-200 flex flex-col justify-between relative group overflow-hidden">
      {/* Top Row: Icon + Trend Badge */}
      <div className="flex items-center justify-between relative z-10">
        <div
          className={cn(
            'w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0',
            iconBgColor,
            iconTextColor
          )}
        >
          {typeof Icon === 'string' ? (
            <span className="text-base font-medium leading-none">{Icon}</span>
          ) : (
            <Icon className="w-4 h-4 stroke-[1.75]" />
          )}
        </div>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-normal bg-emerald-50/80 text-emerald-700 border border-emerald-200/60">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          {trend}
        </span>
      </div>

      {/* Bottom Content: Value + Label */}
      <div className="mt-4 relative z-10">
        <h3 className="text-2xl font-medium text-slate-900 tracking-tight tabular-nums leading-tight">
          {value}
        </h3>
        <p className="text-xs text-slate-500 font-normal mt-1 truncate">{label}</p>
      </div>
    </div>
  );
};
