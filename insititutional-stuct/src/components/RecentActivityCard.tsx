'use client';

import React from 'react';
import { Clock } from 'lucide-react';
import { PlatformActivity } from '@/types';
import { cn } from '@/lib/utils';

interface RecentActivityCardProps {
  activities: PlatformActivity[];
}

export const RecentActivityCard: React.FC<RecentActivityCardProps> = ({ activities }) => {
  const defaultActivities = [
    {
      id: '1',
      title: 'Tenant active',
      description: 'Primary institutional tenant provisioned in database',
      time_ago: '1 hr ago',
      color: 'green',
    },
  ];

  const items = activities && activities.length > 0 ? activities.slice(0, 4) : defaultActivities;

  const getDotColor = (color: string) => {
    switch (color) {
      case 'purple':
        return 'bg-purple-600 ring-4 ring-purple-50';
      case 'blue':
        return 'bg-sky-500 ring-4 ring-sky-50';
      case 'green':
        return 'bg-emerald-500 ring-4 ring-emerald-50';
      case 'amber':
        return 'bg-amber-500 ring-4 ring-amber-50';
      case 'rose':
        return 'bg-rose-500 ring-4 ring-rose-50';
      default:
        return 'bg-indigo-600 ring-4 ring-indigo-50';
    }
  };

  return (
    <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-6 border border-slate-200/70 shadow-2xs hover:shadow-md transition-all duration-200">
      {/* Header */}
      <div className="flex items-center gap-3 mb-5">
        <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shadow-2xs flex-shrink-0">
          <Clock className="w-4.5 h-4.5" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-slate-900 leading-tight">
            Recent Activity
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">Platform-wide audit updates</p>
        </div>
      </div>

      {/* Timeline */}
      <div className="relative pl-6 space-y-5 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-[1.5px] before:bg-slate-200/70">
        {items.map((item) => (
          <div key={item.id} className="relative group">
            <span
              className={cn(
                'absolute -left-6 top-1 w-2.5 h-2.5 rounded-full',
                getDotColor(item.color)
              )}
            />

            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-slate-800 leading-snug">
                {item.title}
              </p>
              <p className="text-[11px] text-slate-500 leading-normal">
                {item.description}
              </p>
              <span className="text-[10px] text-slate-400 block pt-0.5 font-mono font-medium">
                {item.time_ago || 'Recent'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
