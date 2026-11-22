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
      {/* 1. Module Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs text-slate-400 font-medium tracking-wide">
            {institutionName} • Institutional Portal
          </span>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            {title}
          </h1>
          <p className="text-xs text-slate-500 font-normal mt-0.5">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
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
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{primaryActionLabel}</span>
            </button>
          )}
        </div>
      </div>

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
            className="w-full pl-10 pr-4 py-2 text-xs bg-slate-50 border border-slate-200/90 rounded-xl placeholder:text-slate-400 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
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
                  'px-3 py-1 rounded-lg capitalize transition-colors',
                  activeFilter === opt
                    ? 'bg-white text-indigo-600 font-semibold shadow-xs'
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
                      <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                        <Layers className="w-5 h-5" />
                      </div>
                      <h4 className="text-sm font-semibold text-slate-800">{emptyStateTitle}</h4>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {emptyStateDescription}
                      </p>
                      {primaryActionLabel && onPrimaryAction && (
                        <button
                          onClick={onPrimaryAction}
                          className="mt-3 px-4 py-2 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors inline-flex items-center gap-1.5"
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
