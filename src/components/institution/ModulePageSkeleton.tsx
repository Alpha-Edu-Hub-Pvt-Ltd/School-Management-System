'use client';

import React, { useState } from 'react';
import { Search, Plus, Filter, Download, SlidersHorizontal, ArrowUpDown, Layers } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';

export interface StatItem {
  label: string;
  value: string | number;
  subtext?: string;
}

export interface ColumnDefinition {
  header: string;
  accessor: string;
  className?: string;
}

interface ModulePageSkeletonProps {
  title: string;
  subtitle: string;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  onExport?: () => void;
  stats?: StatItem[];
  searchPlaceholder?: string;
  filterOptions?: string[];
  columns: ColumnDefinition[];
  emptyStateTitle?: string;
  emptyStateDescription?: string;
  children?: React.ReactNode;
}

export const ModulePageSkeleton: React.FC<ModulePageSkeletonProps> = ({
  title,
  subtitle,
  primaryActionLabel = 'Add New',
  onPrimaryAction,
  onExport,
  stats = [],
  searchPlaceholder = 'Search records...',
  filterOptions = ['All', 'Active', 'Archived'],
  columns,
  emptyStateTitle = 'No records created yet',
  emptyStateDescription = 'This module is set up and ready for your institutional workflow and database models.',
  children,
}) => {
  const { institution } = useInstitution();
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState(filterOptions[0] || 'All');

  const institutionName = institution?.name || 'Institutional Portal';

  const defaultExport = () => {
    if (onExport) {
      onExport();
      return;
    }
    const reportData = {
      institution: institutionName,
      module: title,
      generatedAt: new Date().toISOString(),
      stats,
    };
    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${institutionName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Action Toolbar (Directory Name is now centralized in TopNav header) */}
      {(onExport || (primaryActionLabel && onPrimaryAction)) && (
        <div className="flex items-center justify-end gap-2.5">
          <button
            onClick={defaultExport}
            className="px-3 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200/90 rounded-xl shadow-xs hover:bg-slate-50 transition-colors flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-slate-400" />
            <span>Export</span>
          </button>

          {primaryActionLabel && onPrimaryAction && (
            <button
              onClick={onPrimaryAction}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#185adb] hover:bg-[#1344a8] rounded-xl shadow-xs shadow-sky-500/20 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{primaryActionLabel}</span>
            </button>
          )}
        </div>
      )}

      {/* 2. Stats Strip */}
      {stats.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          {stats.map((s, idx) => (
            <div
              key={idx}
              className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]"
            >
              <span className="text-[11px] font-medium text-slate-400 block">{s.label}</span>
              <span className="text-xl font-bold text-slate-900 block mt-1">{s.value}</span>
              {s.subtext && (
                <span className="text-[10px] text-slate-500 block mt-0.5">{s.subtext}</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 3. Search and Filter Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-wrap items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full pl-10 pr-4 py-2 text-xs bg-slate-50 border border-slate-200/90 rounded-xl placeholder:text-slate-400 text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb]"
          />
        </div>

        {/* Filter Pills */}
        {filterOptions.length > 0 && (
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-medium text-slate-600">
            {filterOptions.map((opt) => (
              <button
                key={opt}
                onClick={() => setActiveFilter(opt)}
                className={cn(
                  'px-3 py-1 rounded-lg capitalize transition-colors cursor-pointer',
                  activeFilter === opt
                    ? 'bg-white text-[#185adb] font-semibold shadow-2xs'
                    : 'hover:text-slate-900'
                )}
              >
                {opt}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 4. Table / Content Container */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
        {children ? (
          children
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/60 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                  {columns.map((col, idx) => (
                    <th key={idx} className={cn('py-3 px-4', col.className)}>
                      {col.header}
                    </th>
                  ))}
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td colSpan={columns.length + 1} className="py-16 text-center text-slate-400">
                    <div className="max-w-sm mx-auto space-y-2">
                      <div className="w-12 h-12 rounded-2xl bg-sky-50 text-[#185adb] border border-sky-100 flex items-center justify-center mx-auto">
                        <Layers className="w-5 h-5" />
                      </div>
                      <h4 className="text-sm font-semibold text-slate-800">{emptyStateTitle}</h4>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {emptyStateDescription}
                      </p>
                      {primaryActionLabel && onPrimaryAction && (
                        <button
                          onClick={onPrimaryAction}
                          className="mt-3 px-4 py-2 text-xs font-semibold text-[#185adb] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{primaryActionLabel}</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
