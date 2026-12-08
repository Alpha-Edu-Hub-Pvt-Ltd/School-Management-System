'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Loader2,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Info,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { TimetablePreflightReport, PreflightCheckItem } from '@/lib/timetablePreflight';

interface TimetablePreflightModalProps {
  open: boolean;
  onClose: () => void;
  preflight: TimetablePreflightReport | null;
  loading?: boolean;
  onRefresh?: () => void;
  onGenerateDraft?: () => void;
  generateLabel?: string;
  generating?: boolean;
  onSelectFixHref?: (href: string) => boolean | void;
}

export const TimetablePreflightModal: React.FC<TimetablePreflightModalProps> = ({
  open,
  onClose,
  preflight,
  loading = false,
  onRefresh,
  onGenerateDraft,
  generateLabel,
  generating = false,
  onSelectFixHref,
}) => {
  const [expandedChecks, setExpandedChecks] = useState<Record<string, boolean>>({});

  if (!open) return null;

  const statusMeta =
    preflight?.status === 'ready'
      ? {
          badge: 'Ready for AI Draft',
          desc: 'All campus structure, section hygiene, teacher subject tags, and bell capacity checks passed.',
          bg: 'bg-emerald-50 border-emerald-200 text-emerald-900',
          icon: CheckCircle2,
          iconColor: 'text-emerald-600',
        }
      : preflight?.status === 'blocked'
      ? {
          badge: 'Action Required Before Drafting',
          desc: 'One or more blocking prerequisites are missing. Resolve the failed checks below first.',
          bg: 'bg-rose-50 border-rose-200 text-rose-900',
          icon: XCircle,
          iconColor: 'text-rose-600',
        }
      : {
          badge: 'Review Recommended Before AI Draft',
          desc: 'Core structure is present, with setup notices that could reduce teacher-level accuracy or expose extra sections.',
          bg: 'bg-amber-50 border-amber-200 text-amber-900',
          icon: AlertTriangle,
          iconColor: 'text-amber-600',
        };

  const StatusIcon = statusMeta.icon;

  const toggleExpand = (id: string) => {
    setExpandedChecks((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderIssueLink = (href: string | undefined, label: string, className: string) => {
    if (!href) return null;
    if (onSelectFixHref) {
      return (
        <button
          type="button"
          onClick={() => {
            const handled = onSelectFixHref(href);
            if (handled) onClose();
          }}
          className={className}
        >
          <span>{label}</span>
          <ExternalLink className="w-3 h-3" />
        </button>
      );
    }
    return (
      <Link href={href} onClick={onClose} className={className}>
        <span>{label}</span>
        <ExternalLink className="w-3 h-3" />
      </Link>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="AI Timetable Preflight Checklist"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] bg-white rounded-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-sky-100 text-[#185adb] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <span>AI Timetable Preflight Audit</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 text-[#185adb] border border-sky-200">
                  Live DB Check
                </span>
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Parameters verified before creating a draft timetable with AI or Auto-Scheduler
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Re-run preflight checks"
              >
                <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
                <span className="hidden sm:inline">Re-check</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 flex items-center justify-center cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-4">
          {loading && !preflight ? (
            <div className="py-16 text-center text-xs text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-[#185adb] mx-auto mb-2" />
              Auditing classes, ghost sections, teacher subjects, and bell capacity...
            </div>
          ) : !preflight ? (
            <div className="py-12 text-center text-xs text-slate-500 space-y-2">
              <Info className="w-6 h-6 text-slate-400 mx-auto" />
              <p>Could not load live preflight diagnostics yet.</p>
            </div>
          ) : (
            <>
              {/* Overall Banner */}
              <div className={cn('p-3.5 rounded-2xl border flex items-start gap-3', statusMeta.bg)}>
                <StatusIcon className={cn('w-5 h-5 shrink-0 mt-0.5', statusMeta.iconColor)} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold">{statusMeta.badge}</span>
                    <span className="text-[10px] opacity-75">
                      Checked {new Date(preflight.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-[11px] mt-0.5 opacity-90">{statusMeta.desc}</p>
                </div>
              </div>

              {/* Compact Metrics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="p-2.5 rounded-2xl border border-slate-200 bg-slate-50/60">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Legit Classes</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">
                    {preflight.summary.activeClasses}
                    {preflight.summary.zeroStudentClasses > 0 && (
                      <span className="text-[10px] font-semibold text-amber-600 ml-1">
                        ({preflight.summary.zeroStudentClasses} empty)
                      </span>
                    )}
                  </div>
                </div>
                <div className="p-2.5 rounded-2xl border border-slate-200 bg-slate-50/60">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Ghost Sections</div>
                  <div
                    className={cn(
                      'text-sm font-bold mt-0.5',
                      preflight.summary.ghostSectionsCount === 0 ? 'text-emerald-700' : 'text-amber-700'
                    )}
                  >
                    {preflight.summary.ghostSectionsCount === 0
                      ? 'None Found'
                      : `${preflight.summary.ghostSectionsCount} Detected`}
                  </div>
                </div>
                <div className="p-2.5 rounded-2xl border border-slate-200 bg-slate-50/60">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Teacher Subjects</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">
                    {preflight.summary.teachersWithSubjects}/{preflight.summary.activeTeachers}
                    <span className="text-[10px] font-medium text-slate-500 ml-1">
                      ({preflight.summary.teachersWithRomanTags} Roman)
                    </span>
                  </div>
                </div>
                <div className="p-2.5 rounded-2xl border border-slate-200 bg-slate-50/60">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Subject Coverage</div>
                  <div
                    className={cn(
                      'text-sm font-bold mt-0.5',
                      preflight.summary.uncoveredSubjectPairs === 0 ? 'text-emerald-700' : 'text-amber-700'
                    )}
                  >
                    {preflight.summary.uncoveredSubjectPairs === 0
                      ? '100% Covered'
                      : `${preflight.summary.uncoveredSubjectPairs} Uncovered`}
                  </div>
                </div>
                <div className="p-2.5 rounded-2xl border border-slate-200 bg-slate-50/60 col-span-2 sm:col-span-1">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Load vs Cap</div>
                  <div
                    className={cn(
                      'text-sm font-bold mt-0.5',
                      preflight.summary.totalPeriodDemand <= preflight.summary.totalTeacherCapacity
                        ? 'text-slate-900'
                        : 'text-amber-700'
                    )}
                  >
                    {preflight.summary.totalPeriodDemand}/{preflight.summary.totalTeacherCapacity} p/wk
                  </div>
                </div>
              </div>

              {/* Parameter Check Cards */}
              <div className="space-y-2.5">
                {preflight.checks.map((chk: PreflightCheckItem) => {
                  const isPass = chk.status === 'pass';
                  const isFail = chk.status === 'fail';
                  const expanded = Boolean(expandedChecks[chk.id]) || chk.issues.length <= 3;
                  const visibleIssues = expanded ? chk.issues : chk.issues.slice(0, 3);

                  return (
                    <div
                      key={chk.id}
                      className={cn(
                        'rounded-2xl border p-3.5 transition-colors',
                        isPass
                          ? 'border-emerald-200/80 bg-emerald-50/25'
                          : isFail
                          ? 'border-rose-200 bg-rose-50/40'
                          : 'border-amber-200/90 bg-amber-50/35'
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {isPass ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : isFail ? (
                            <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-slate-900">{chk.title}</span>
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-slate-500">
                                {chk.category}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 mt-0.5">{chk.summary}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-full text-[10px] font-bold border',
                              isPass
                                ? 'bg-emerald-100/70 text-emerald-800 border-emerald-200'
                                : isFail
                                ? 'bg-rose-100/70 text-rose-800 border-rose-200'
                                : 'bg-amber-100/70 text-amber-800 border-amber-200'
                            )}
                          >
                            {chk.passedCount}/{chk.totalCount}
                          </span>
                          {!isPass &&
                            chk.fixHref &&
                            renderIssueLink(
                              chk.fixHref,
                              chk.fixLabel || 'Fix',
                              'px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-sky-300 text-[#185adb] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer'
                            )}
                        </div>
                      </div>

                      {chk.issues.length > 0 && (
                        <div className="mt-2.5 pl-6 space-y-1.5">
                          {visibleIssues.map((issue, idx) => (
                            <div
                              key={`${chk.id}-iss-${idx}`}
                              className="flex items-start justify-between gap-2 text-[11px] bg-white/85 rounded-xl px-2.5 py-1.5 border border-slate-200/70"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-slate-800">{issue.label}: </span>
                                <span className="text-slate-600">{issue.detail}</span>
                              </div>
                              {issue.href &&
                                renderIssueLink(
                                  issue.href,
                                  'Open',
                                  'text-[#185adb] font-semibold shrink-0 hover:underline inline-flex items-center gap-0.5 cursor-pointer'
                                )}
                            </div>
                          ))}

                          {chk.issues.length > 3 && (
                            <button
                              type="button"
                              onClick={() => toggleExpand(chk.id)}
                              className="text-[10px] font-bold text-[#185adb] hover:underline inline-flex items-center gap-1 cursor-pointer pt-0.5"
                            >
                              {expanded ? (
                                <>
                                  <ChevronUp className="w-3 h-3" />
                                  <span>Show fewer items</span>
                                </>
                              ) : (
                                <>
                                  <ChevronDown className="w-3 h-3" />
                                  <span>Show all {chk.issues.length} flagged items</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 flex-wrap">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>Draft generation never overwrites your active published timetable.</span>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Close
            </button>
            {onGenerateDraft && (
              <button
                type="button"
                disabled={!preflight?.canGenerate || generating}
                onClick={() => {
                  onGenerateDraft();
                  onClose();
                }}
                className={cn(
                  'px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
                  preflight?.status === 'warning'
                    ? 'bg-amber-600 hover:bg-amber-700 text-white'
                    : 'bg-[#185adb] hover:bg-[#1344a8] text-white'
                )}
              >
                {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>
                  {generateLabel ||
                    (preflight?.status === 'warning' ? 'Generate Draft Anyway' : 'Proceed & Generate Draft')}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
