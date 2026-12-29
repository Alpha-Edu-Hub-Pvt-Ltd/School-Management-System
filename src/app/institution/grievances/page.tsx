'use client';

import React, { useState } from 'react';
import { MessageSquareWarning, Wrench } from 'lucide-react';
import { TicketsWorkspace } from '@/components/institution/rms/TicketsWorkspace';
import { TasksBoardView } from '@/components/operations/TasksBoardView';
import { cn } from '@/lib/utils';

export default function InstitutionGrievancesAndTasksPage() {
  const [tab, setTab] = useState<'grievances' | 'tasks'>('grievances');

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200 w-fit">
        <button
          type="button"
          onClick={() => setTab('grievances')}
          className={cn(
            'px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer',
            tab === 'grievances' ? 'bg-[#185adb] text-white' : 'text-slate-600 hover:bg-slate-50'
          )}
        >
          <MessageSquareWarning className="w-3.5 h-3.5" />
          <span>Grievances &amp; RMS</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('tasks')}
          className={cn(
            'px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer',
            tab === 'tasks' ? 'bg-[#185adb] text-white' : 'text-slate-600 hover:bg-slate-50'
          )}
        >
          <Wrench className="w-3.5 h-3.5" />
          <span>Tasks &amp; Repairs</span>
        </button>
      </div>

      {tab === 'grievances' ? <TicketsWorkspace /> : <TasksBoardView mode="admin" />}
    </div>
  );
}
