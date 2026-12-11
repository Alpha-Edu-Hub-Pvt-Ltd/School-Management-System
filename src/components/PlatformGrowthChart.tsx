'use client';

import React, { useState } from 'react';
import { Building, ChevronDown } from 'lucide-react';
import { MetricsHistoryPoint } from '@/types';

interface PlatformGrowthChartProps {
  data: MetricsHistoryPoint[];
}

function buildFallbackPoints() {
  const now = new Date();
  const list: Array<{ month_label: string; active_institutions: number; total_students: number }> = [];
  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    list.push({
      month_label: d.toLocaleString('en-US', { month: 'short' }),
      active_institutions: 0,
      total_students: 0,
    });
  }
  return list;
}

export const PlatformGrowthChart: React.FC<PlatformGrowthChartProps> = ({ data }) => {
  const [selectedRange, setSelectedRange] = useState<'Last 6 Months' | 'Last 12 Months'>('Last 6 Months');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const sourcePoints = data && data.length > 0 ? data : buildFallbackPoints();
  const points = selectedRange === 'Last 12 Months' ? sourcePoints.slice(-12) : sourcePoints.slice(-6);

  // Coordinate mapping for SVG
  const width = 640;
  const height = 220;
  const paddingLeft = 45;
  const paddingRight = 35;
  const paddingTop = 30;
  const paddingBottom = 40;

  const chartWidth = width - paddingLeft - paddingRight;
  const chartHeight = height - paddingTop - paddingBottom;

  const vals = points.map((p) => Number(p.active_institutions || 0));
  const rawMax = Math.max(...vals, 4);
  const maxVal = Math.max(4, Math.ceil(rawMax / 4) * 4);
  const minVal = 0;

  const getY = (val: number) =>
    paddingTop + chartHeight - ((val - minVal) / (maxVal - minVal)) * chartHeight;

  const getX = (index: number) =>
    paddingLeft + (index / Math.max(points.length - 1, 1)) * chartWidth;

  const coords = points.map((p, i) => ({
    x: getX(i),
    y: getY(Number(p.active_institutions)),
    ...p,
  }));

  // Build line path
  let pathD = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const mx = (p0.x + p1.x) / 2;
    pathD += ` C ${mx} ${p0.y}, ${mx} ${p1.y}, ${p1.x} ${p1.y}`;
  }

  const lastCoord = coords[coords.length - 1];
  const firstCoord = coords[0];
  const areaD = `${pathD} L ${lastCoord.x} ${paddingTop + chartHeight} L ${firstCoord.x} ${
    paddingTop + chartHeight
  } Z`;

  const yTicks = [maxVal, Math.round(maxVal * 0.75), Math.round(maxVal * 0.5), Math.round(maxVal * 0.25), 0];

  const activeIdx = hoveredIndex !== null ? hoveredIndex : coords.length - 1;

  return (
    <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-6 border border-slate-200/70 shadow-2xs hover:shadow-md transition-all duration-200">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#3e83f7] flex items-center justify-center shadow-2xs flex-shrink-0">
            <Building className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 leading-tight">
              Platform Growth
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">Total provisioned institutions & tenants over time</p>
          </div>
        </div>

        {/* Range Selector */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50/80 hover:bg-slate-100/90 border border-slate-200/80 rounded-xl shadow-2xs transition-colors cursor-pointer"
            onClick={() => {
              setHoveredIndex(null);
              setSelectedRange((prev) => (prev === 'Last 6 Months' ? 'Last 12 Months' : 'Last 6 Months'));
            }}
          >
            <span>{selectedRange}</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>
        </div>
      </div>

      {/* SVG Chart */}
      <div className="relative w-full overflow-hidden select-none">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
          <defs>
            <linearGradient id="skyBlueGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3e83f7" stopOpacity="0.28" />
              <stop offset="60%" stopColor="#60a5fa" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#93c5fd" stopOpacity="0.0" />
            </linearGradient>
            <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#2563eb" floodOpacity="0.25" />
            </filter>
          </defs>

          {/* Grid lines */}
          {yTicks.map((tick, i) => {
            const y = getY(tick);
            return (
              <g key={i}>
                <line
                  x1={paddingLeft}
                  y1={y}
                  x2={width - paddingRight}
                  y2={y}
                  stroke="#F1F5F9"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <text
                  x={paddingLeft - 10}
                  y={y + 3.5}
                  textAnchor="end"
                  className="text-[10px] fill-slate-400 font-normal"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Area fill */}
          <path d={areaD} fill="url(#skyBlueGradient)" />

          {/* Line stroke */}
          <path
            d={pathD}
            fill="none"
            stroke="#3e83f7"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Dots */}
          {coords.map((coord, i) => {
            const isHovered = activeIdx === i;
            return (
              <g
                key={i}
                className="cursor-pointer group"
                onMouseEnter={() => setHoveredIndex(i)}
                onMouseLeave={() => setHoveredIndex(null)}
              >
                <circle cx={coord.x} cy={coord.y} r="12" fill="transparent" />
                {isHovered && (
                  <circle cx={coord.x} cy={coord.y} r="7" fill="#3e83f7" fillOpacity="0.25" />
                )}
                <circle
                  cx={coord.x}
                  cy={coord.y}
                  r={isHovered ? 4.5 : 3.5}
                  fill="#ffffff"
                  stroke="#2563eb"
                  strokeWidth="2.5"
                />
                <text
                  x={coord.x}
                  y={height - 12}
                  textAnchor="middle"
                  className={`text-[10px] ${
                    isHovered ? 'fill-[#3e83f7] font-semibold' : 'fill-slate-400 font-normal'
                  }`}
                >
                  {coord.month_label}
                </text>
              </g>
            );
          })}

          {/* Active Tooltip Pill */}
          {coords[activeIdx] && (() => {
            const active = coords[activeIdx];
            const count = Number(active.active_institutions || 0);
            const label = `${active.month_label}: ${count} ${count === 1 ? 'Institution' : 'Institutions'}`;
            const pillW = Math.max(96, label.length * 6.2 + 16);
            const pillX = Math.max(paddingLeft + pillW / 2, Math.min(width - paddingRight - pillW / 2, active.x));
            const pillY = Math.max(paddingTop - 8, active.y - 28);
            const arrowDx = Math.max(-pillW / 2 + 8, Math.min(pillW / 2 - 8, active.x - pillX));
            return (
              <g transform={`translate(${pillX}, ${pillY})`} filter="url(#shadow)">
                <rect x={-pillW / 2} y="-13" width={pillW} height="22" rx="6" fill="#3e83f7" />
                <polygon points={`${arrowDx - 5},9 ${arrowDx + 5},9 ${arrowDx},13`} fill="#3e83f7" />
                <text x="0" y="2" textAnchor="middle" className="text-[10px] fill-white font-medium">
                  {label}
                </text>
              </g>
            );
          })()}
        </svg>
      </div>
    </div>
  );
};
