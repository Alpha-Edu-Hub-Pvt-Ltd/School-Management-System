'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  Ticket,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type RangeKey = '30d' | '90d' | '6m';

interface AnalysisPayload {
  range: RangeKey;
  kpis: {
    feeVolumeTotal: number;
    feeVolumeRange: number;
    receiptsCount: number;
    onlineSharePct: number;
    operationalActionsRange: number;
    totalTickets: number;
    openTickets: number;
    slaResolutionPct: number;
    platformHealthScore: number;
  };
  roleDistribution: { key: string; label: string; count: number; color: string }[];
  totalUsers: number;
  moduleAdoption: { module: string; records: number; tenants: number }[];
  trendSeries: {
    label: string;
    sortKey: string;
    feeAmount: number;
    operationalActions: number;
  }[];
  tenantScorecards: {
    id: string;
    name: string;
    slug: string;
    status: string;
    studentCount: number;
    staffCount: number;
    seatPct: number;
    feeCollected: number;
    attendanceCount: number;
    assignmentsCount: number;
    examsCount: number;
    openTickets: number;
    busCount: number;
    healthScore: number;
  }[];
}

export const AnalyticsView: React.FC = () => {
  const [range, setRange] = useState<RangeKey>('30d');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AnalysisPayload | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const loadAnalysis = async (nextRange: RangeKey) => {
    try {
      setLoading(true);
      const res = await fetch(`/api/superadmin/analysis?range=${nextRange}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (json.success) {
        setData(json as AnalysisPayload);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAnalysis(range);
  }, [range]);

  const series = useMemo(() => data?.trendSeries ?? [], [data?.trendSeries]);
  const maxFee = useMemo(
    () => Math.max(1, ...series.map((p) => p.feeAmount)),
    [series]
  );
  const maxActions = useMemo(
    () => Math.max(1, ...series.map((p) => p.operationalActions)),
    [series]
  );

  // Build SVG dual-line paths (width 640, height 190)
  const chartGeom = useMemo(() => {
    const w = 640;
    const h = 180;
    const padX = 24;
    const padY = 18;
    const usableW = w - padX * 2;
    const usableH = h - padY * 2;
    if (series.length === 0) {
      return { w, h, feePoints: [], actPoints: [], feePath: '', actPath: '', areaPath: '' };
    }
    const stepX = series.length > 1 ? usableW / (series.length - 1) : 0;
    const feePoints = series.map((p, i) => ({
      x: series.length === 1 ? w / 2 : padX + i * stepX,
      y: padY + usableH - (p.feeAmount / maxFee) * usableH,
    }));
    const actPoints = series.map((p, i) => ({
      x: series.length === 1 ? w / 2 : padX + i * stepX,
      y: padY + usableH - (p.operationalActions / maxActions) * usableH,
    }));
    const toPath = (pts: { x: number; y: number }[]) =>
      pts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
    const feePath = toPath(feePoints);
    const actPath = toPath(actPoints);
    const last = feePoints[feePoints.length - 1];
    const first = feePoints[0];
    const areaPath = `${feePath} L ${last.x.toFixed(1)} ${(h - padY).toFixed(1)} L ${first.x.toFixed(1)} ${(h - padY).toFixed(1)} Z`;
    return { w, h, feePoints, actPoints, feePath, actPath, areaPath };
  }, [series, maxFee, maxActions]);

  // Donut segments
  const donutSegments = useMemo(() => {
    const roles = data?.roleDistribution ?? [];
    const total = Math.max(1, data?.totalUsers ?? 0);
    const radius = 46;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return roles.map((r) => {
      const fraction = r.count / total;
      const dash = fraction * circumference;
      const seg = { ...r, dash, offset, circumference };
      offset += dash;
      return seg;
    });
  }, [data?.roleDistribution, data?.totalUsers]);

  const maxModuleRecords = useMemo(
    () => Math.max(1, ...(data?.moduleAdoption ?? []).map((m) => m.records)),
    [data?.moduleAdoption]
  );

  const healthScore = data?.kpis.platformHealthScore ?? 0;
  const gaugeArcLength = 157; // semi-circle r=50 -> pi*50 ≈ 157
  const gaugeFill = (healthScore / 100) * gaugeArcLength;

  if (loading && !data) {
    return (
      <div className="bg-white rounded-xl border border-slate-200/80 p-12 flex items-center justify-center gap-2.5 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-[#185adb]" />
        <span>Computing platform telemetry...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-16">
      {/* Top Range & Refresh Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 bg-white border border-slate-200/90 p-1 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] text-xs">
          {(
            [
              { id: '30d', label: '30 Days' },
              { id: '90d', label: '90 Days' },
              { id: '6m', label: '6 Months' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={cn(
                'px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer',
                range === opt.id
                  ? 'bg-[#185adb] text-white font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void loadAnalysis(range)}
          disabled={loading}
          className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer shadow-[0_1px_2px_rgba(15,23,42,0.03)] disabled:opacity-60"
        >
          <RefreshCw className={cn('w-3.5 h-3.5 text-slate-500', loading && 'animate-spin')} />
          <span>Sync Live</span>
        </button>
      </div>

      {/* ROW 1: OPERATIONAL VELOCITY KPIs (Distinct from Platform Overview) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Fee Volume Processed</span>
            <CreditCard className="w-4 h-4 text-[#185adb]" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
            ₹{(data?.kpis.feeVolumeTotal ?? 0).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-emerald-600 font-medium mt-1 tabular-nums">
            {data?.kpis.receiptsCount ?? 0} receipts · {data?.kpis.onlineSharePct ?? 0}% online
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Operational Events</span>
            <Activity className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
            {(data?.kpis.operationalActionsRange ?? 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-1">
            Attendance, tasks, RFID &amp; trips
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>RMS SLA Resolution</span>
            <Ticket className="w-4 h-4 text-violet-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
            {data?.kpis.slaResolutionPct ?? 100}%
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-1 tabular-nums">
            {data?.kpis.openTickets ?? 0} open / {data?.kpis.totalTickets ?? 0} total
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Campus Health Index</span>
            <CheckCircle2 className="w-4 h-4 text-teal-600" />
          </div>
          <div className="text-2xl font-bold text-[#185adb] tabular-nums mt-1.5">
            {healthScore}/100
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-1 tabular-nums">
            {data?.tenantScorecards.length ?? 0} active &amp; archived tenants
          </div>
        </div>
      </div>

      {/* ROW 2: DUAL-LINE TREND + USER ROLE DONUT + HEALTH GAUGE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Dual-Line Telemetry Trend */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Collection &amp; Activity Velocity
            </h3>
            <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#185adb]" />
                Fees (₹)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Activity
              </span>
            </div>
          </div>

          {series.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-slate-400">
              No transactions or activity in this window
            </div>
          ) : (
            <div className="relative">
              <svg
                viewBox={`0 0 ${chartGeom.w} ${chartGeom.h}`}
                className="w-full h-44 overflow-visible"
              >
                <defs>
                  <linearGradient id="feeAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#185adb" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="#185adb" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {[0.25, 0.5, 0.75].map((pct) => (
                  <line
                    key={pct}
                    x1={24}
                    x2={chartGeom.w - 24}
                    y1={18 + (chartGeom.h - 36) * pct}
                    y2={18 + (chartGeom.h - 36) * pct}
                    stroke="#f1f5f9"
                    strokeWidth="1"
                  />
                ))}
                <path d={chartGeom.areaPath} fill="url(#feeAreaGrad)" />
                <path
                  d={chartGeom.feePath}
                  fill="none"
                  stroke="#185adb"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d={chartGeom.actPath}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray="4 3"
                />
                {chartGeom.feePoints.map((pt, idx) => (
                  <g key={series[idx].sortKey}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={hoverIdx === idx ? 5 : 3}
                      fill="#185adb"
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />
                    <circle
                      cx={chartGeom.actPoints[idx].x}
                      cy={chartGeom.actPoints[idx].y}
                      r={hoverIdx === idx ? 4.5 : 2.5}
                      fill="#10b981"
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />
                    <rect
                      x={pt.x - 14}
                      y={0}
                      width={28}
                      height={chartGeom.h}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoverIdx(idx)}
                      onMouseLeave={() => setHoverIdx(null)}
                    />
                  </g>
                ))}
              </svg>

              {hoverIdx !== null && series[hoverIdx] && (
                <div className="mt-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] flex items-center justify-between tabular-nums">
                  <span className="font-semibold">{series[hoverIdx].label}</span>
                  <span>
                    Fees: ₹{series[hoverIdx].feeAmount.toLocaleString('en-IN')} · Activity:{' '}
                    {series[hoverIdx].operationalActions}
                  </span>
                </div>
              )}

              <div className="flex justify-between text-[10px] font-mono text-slate-400 px-2 mt-1">
                <span>{series[0]?.label}</span>
                <span>{series[Math.floor(series.length / 2)]?.label}</span>
                <span>{series[series.length - 1]?.label}</span>
              </div>
            </div>
          )}
        </div>

        {/* User Role Distribution Donut */}
        <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-slate-900">User Distribution</h3>
            <Users className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex items-center justify-center my-2 relative">
            <svg viewBox="0 0 120 120" className="w-32 h-32 -rotate-90">
              <circle
                cx="60"
                cy="60"
                r="46"
                fill="none"
                stroke="#f1f5f9"
                strokeWidth="12"
              />
              {donutSegments.map((seg) => (
                <circle
                  key={seg.key}
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="12"
                  strokeDasharray={`${seg.dash} ${seg.circumference}`}
                  strokeDashoffset={-seg.offset}
                  strokeLinecap="butt"
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-bold text-slate-900 tabular-nums">
                {data?.totalUsers ?? 0}
              </span>
              <span className="text-[10px] font-medium text-slate-400 uppercase">Active</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100">
            {(data?.roleDistribution ?? []).map((r) => (
              <div key={r.key} className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-slate-600 truncate">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: r.color }} />
                  {r.label}
                </span>
                <span className="font-semibold text-slate-900 tabular-nums">{r.count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Platform Adoption Gauge */}
        <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-slate-900">Platform Adoption</h3>
            <BarChart3 className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex flex-col items-center justify-center my-2">
            <svg viewBox="0 0 130 78" className="w-40 h-24">
              <path
                d="M 15 65 A 50 50 0 0 1 115 65"
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <path
                d="M 15 65 A 50 50 0 0 1 115 65"
                fill="none"
                stroke={healthScore >= 70 ? '#059669' : healthScore >= 40 ? '#185adb' : '#d97706'}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={`${gaugeFill} ${gaugeArcLength}`}
              />
            </svg>
            <div className="-mt-6 text-center">
              <div className="text-2xl font-bold text-slate-900 tabular-nums">{healthScore}</div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Composite Score
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100 tabular-nums">
            <div>
              <span className="text-[10px] text-slate-400 block">Online Fee Mix</span>
              <span className="font-semibold text-slate-900">{data?.kpis.onlineSharePct ?? 0}%</span>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-slate-400 block">Range Yield</span>
              <span className="font-semibold text-emerald-700">
                ₹{(data?.kpis.feeVolumeRange ?? 0).toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ROW 3: MODULE ADOPTION BAR CHART + TENANT HEALTH MATRIX */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Module Usage Bars */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Module Usage Depth</h3>
            <span className="text-[11px] font-mono text-slate-400">Records · Campuses</span>
          </div>

          <div className="space-y-2.5">
            {(data?.moduleAdoption ?? []).map((mod) => {
              const widthPct =
                mod.records > 0 ? Math.max(6, Math.round((mod.records / maxModuleRecords) * 100)) : 2;
              return (
                <div key={mod.module} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700">{mod.module}</span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {mod.records.toLocaleString()} · {mod.tenants} school{mod.tenants === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#185adb] transition-all duration-300"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Tenant Health & Adoption Scorecards */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#185adb]" />
              <h3 className="text-sm font-semibold text-slate-900">Tenant Operational Health</h3>
            </div>
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
              {data?.tenantScorecards.length ?? 0} campuses
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200/70 text-[10.5px] font-mono font-semibold uppercase text-slate-500">
                  <th className="py-2.5 px-4">Campus</th>
                  <th className="py-2.5 px-3">Seats</th>
                  <th className="py-2.5 px-3">Fees (₹)</th>
                  <th className="py-2.5 px-3">Attendance</th>
                  <th className="py-2.5 px-3">Tasks / Exams</th>
                  <th className="py-2.5 px-4 text-right">Health</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.tenantScorecards ?? []).map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">{t.name}</div>
                      <div className="text-[10.5px] font-mono text-slate-400">
                        {t.slug} · {t.status}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                      {t.studentCount} ({t.seatPct}%)
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-800">
                      ₹{t.feeCollected.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                      {t.attendanceCount.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                      {t.assignmentsCount} / {t.examsCount}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-md text-[10.5px] font-mono font-semibold tabular-nums',
                          t.healthScore >= 70
                            ? 'bg-emerald-50 text-emerald-700'
                            : t.healthScore >= 40
                              ? 'bg-sky-50 text-[#185adb]'
                              : 'bg-amber-50 text-amber-800'
                        )}
                      >
                        {t.healthScore}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
