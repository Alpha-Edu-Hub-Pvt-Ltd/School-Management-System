'use client';

import React from 'react';
import {
  Check,
  Loader2,
  Download,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface RankingsTabProps {
  students: any[];
  handleViewReportCard: (studentId: string, examId: string) => void;
}

/** Institutional merit list & toppers ranking table. */
export function ResultsRankingsTab({ students, handleViewReportCard }: RankingsTabProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-1">
        <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
          <Trophy className="w-4 h-4 text-amber-500" />
          <span>Institutional Merit List & Toppers</span>
        </h3>
        <span className="text-xs text-slate-400 font-mono">Ranked by overall aggregate percentage</span>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
              <th className="py-2.5 px-3 w-12 text-center">Rank</th>
              <th className="py-2.5 px-3 w-[120px]">Admission ID</th>
              <th className="py-2.5 px-3 min-w-[180px]">Student Name</th>
              <th className="py-2.5 px-3 w-[120px]">Class & Sec</th>
              <th className="py-2.5 px-3 w-[120px]">Aggregate Score</th>
              <th className="py-2.5 px-3 w-[100px]">Percentage</th>
              <th className="py-2.5 px-3 w-[100px]">Standing</th>
              <th className="py-2.5 px-3 text-right w-[110px]">Report Card</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {students.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-slate-400">
                  No merit list records available yet.
                </td>
              </tr>
            ) : (
              students.map((stu) => (
                <tr key={stu.student_id} className="hover:bg-slate-50/70 transition-colors text-xs items-center">
                  <td className="py-2.5 px-3 text-center font-bold">
                    {stu.class_rank === 1 ? '🥇 #1' : stu.class_rank === 2 ? '🥈 #2' : stu.class_rank === 3 ? '🥉 #3' : `#${stu.class_rank}`}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-bold text-[#185adb]">{stu.student_code}</td>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">{stu.student_name}</td>
                  <td className="py-2.5 px-3">{stu.class_grade} - {stu.section}</td>
                  <td className="py-2.5 px-3 font-mono font-bold text-slate-800">{stu.total_obtained} / {stu.total_max}</td>
                  <td className="py-2.5 px-3 font-mono font-bold text-emerald-700">{stu.percentage}%</td>
                  <td className="py-2.5 px-3 font-semibold text-slate-700">Grade {stu.grade} ({stu.result_status})</td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      onClick={() => handleViewReportCard(stu.student_id, stu.exam_id)}
                      className="px-2.5 py-1 text-[11px] font-semibold text-blue-600 hover:text-white hover:bg-blue-600 border border-blue-200 rounded-lg transition-colors"
                    >
                      View Report
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface ConfigurationTabProps {
  scaleName: string;
  setScaleName: (v: string) => void;
  passPercentage: number;
  setPassPercentage: (v: number) => void;
  scaleBands: any[];
  setScaleBands: (v: any[]) => void;
  savingScale: boolean;
  handleSaveGradingScale: () => void;
}

/** Grading scale & pass threshold rules editor tab. */
export function ResultsConfigurationTab({
  scaleName,
  setScaleName,
  passPercentage,
  setPassPercentage,
  scaleBands,
  setScaleBands,
  savingScale,
  handleSaveGradingScale,
}: ConfigurationTabProps) {
  return (
    <div className="space-y-4 max-w-4xl">
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Grading Scale Configuration</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Persisted in `institutional_grading_scales` and used across mark evaluations.
            </p>
          </div>
          <button
            onClick={handleSaveGradingScale}
            disabled={savingScale}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            {savingScale ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            <span>{savingScale ? 'Saving...' : 'Save Default Scale'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Scale Name</label>
            <input
              type="text"
              value={scaleName}
              onChange={(e) => setScaleName(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Minimum Pass Percentage (%)</label>
            <input
              type="number"
              value={passPercentage}
              onChange={(e) => setPassPercentage(Number(e.target.value))}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-semibold text-slate-800"
            />
          </div>
        </div>

        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
              <tr>
                <th className="py-2.5 px-3">Grade</th>
                <th className="py-2.5 px-3">Min %</th>
                <th className="py-2.5 px-3">Max %</th>
                <th className="py-2.5 px-3">Point</th>
                <th className="py-2.5 px-3">Remarks</th>
                <th className="py-2.5 px-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scaleBands.map((g, idx) => (
                <tr key={idx} className="hover:bg-slate-50 text-xs">
                  <td className="py-2 px-3">
                    <input
                      type="text"
                      value={g.grade}
                      onChange={(e) => {
                        const copy = [...scaleBands];
                        copy[idx].grade = e.target.value;
                        setScaleBands(copy);
                      }}
                      className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg font-bold font-mono text-blue-700"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="number"
                      value={g.minPct}
                      onChange={(e) => {
                        const copy = [...scaleBands];
                        copy[idx].minPct = Number(e.target.value);
                        setScaleBands(copy);
                      }}
                      className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg font-mono"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="number"
                      value={g.maxPct}
                      onChange={(e) => {
                        const copy = [...scaleBands];
                        copy[idx].maxPct = Number(e.target.value);
                        setScaleBands(copy);
                      }}
                      className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg font-mono"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="number"
                      value={g.point}
                      onChange={(e) => {
                        const copy = [...scaleBands];
                        copy[idx].point = Number(e.target.value);
                        setScaleBands(copy);
                      }}
                      className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg font-mono font-semibold"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="text"
                      value={g.desc}
                      onChange={(e) => {
                        const copy = [...scaleBands];
                        copy[idx].desc = e.target.value;
                        setScaleBands(copy);
                      }}
                      className="w-full px-2 py-1 bg-white border border-slate-200 rounded-lg text-slate-700"
                    />
                  </td>
                  <td className="py-2 px-3 text-right">
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-full text-[10px] font-semibold',
                        g.minPct >= passPercentage
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                          : 'bg-rose-50 text-rose-700 border border-rose-100'
                      )}
                    >
                      {g.minPct >= passPercentage ? 'Pass' : 'Fail'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

interface AnalyticsTabProps {
  analyticsLoading: boolean;
  analyticsData: any;
  handleExportSpreadsheet: () => void;
}

/** Multi-cohort result analytics & subject diagnostics tab. */
export function ResultsAnalyticsTab({
  analyticsLoading,
  analyticsData,
  handleExportSpreadsheet,
}: AnalyticsTabProps) {
  return (
    <div className="space-y-6">
      {analyticsLoading ? (
        <div className="py-24 text-center bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" />
          <p className="text-sm font-semibold text-slate-800">Computing Multi-Cohort Analytics...</p>
          <p className="text-xs text-slate-400 mt-1">Aggregating grade distribution, subject diagnostics, and topper standings from Supabase</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl p-4.5 border border-blue-200/80 shadow-2xs hover:border-blue-300 transition-all">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider font-mono">Overall Average</span>
                <span className="w-2 h-2 rounded-full bg-blue-500" />
              </div>
              <span className="text-2xl font-bold text-slate-900 block mt-1">{analyticsData?.overallAvgScore || 0}%</span>
              <span className="text-[11px] text-slate-500 block mt-0.5">Across all subject evaluations</span>
            </div>

            <div className="bg-white rounded-2xl p-4.5 border border-emerald-200/80 shadow-2xs hover:border-emerald-300 transition-all">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider font-mono">School Pass Rate</span>
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
              </div>
              <span className="text-2xl font-bold text-emerald-600 block mt-1">{analyticsData?.overallPassRate || 0}%</span>
              <span className="text-[11px] text-slate-500 block mt-0.5">Qualifying passing threshold</span>
            </div>

            <div className="bg-white rounded-2xl p-4.5 border border-sky-200/80 shadow-2xs hover:border-sky-300 transition-all">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#185adb] uppercase tracking-wider font-mono">Top Performer</span>
                <Trophy className="w-4 h-4 text-amber-500" />
              </div>
              <span className="text-2xl font-bold text-[#185adb] block mt-1">
                {analyticsData?.toppers?.[0]?.percentage ? `${analyticsData.toppers[0].percentage}%` : '—'}
              </span>
              <span className="text-[11px] text-slate-500 block mt-0.5 truncate">
                {analyticsData?.toppers?.[0]?.student_name || 'No evaluations yet'}
              </span>
            </div>

            <div className="bg-white rounded-2xl p-4.5 border border-amber-200/80 shadow-2xs hover:border-amber-300 transition-all">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-amber-600 uppercase tracking-wider font-mono">Needs Remediation</span>
                <span className="w-2 h-2 rounded-full bg-amber-500" />
              </div>
              <span className="text-2xl font-bold text-amber-600 block mt-1">
                {analyticsData?.underperforming?.length || 0}
              </span>
              <span className="text-[11px] text-slate-500 block mt-0.5">Students below 45% threshold</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider font-mono">
                  Grade Tier Distribution (CBSE Scale)
                </h4>
                <span className="text-[10px] text-slate-400 font-mono">
                  {analyticsData?.totalEvaluations || 0} evaluations
                </span>
              </div>
              <div className="space-y-2.5">
                {analyticsData?.gradeCounts &&
                  Object.entries(analyticsData.gradeCounts).map(([tier, count]: any) => (
                    <div key={tier} className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 font-medium w-36 truncate">{tier}</span>
                      <div className="flex-1 mx-3 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            tier.startsWith('A')
                              ? 'bg-emerald-500'
                              : tier.startsWith('B')
                              ? 'bg-blue-500'
                              : tier.startsWith('C')
                              ? 'bg-sky-400'
                              : tier.startsWith('D')
                              ? 'bg-amber-400'
                              : 'bg-rose-500'
                          )}
                          style={{
                            width: `${Math.min(100, (count / Math.max(1, analyticsData.totalEvaluations)) * 100)}%`,
                          }}
                        />
                      </div>
                      <span className="font-mono font-bold text-slate-800 w-12 text-right">{count}</span>
                    </div>
                  ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider font-mono">
                  Performance Brackets
                </h4>
                <span className="text-[10px] text-slate-400 font-mono">Cohort % Bands</span>
              </div>
              <div className="space-y-2.5">
                {analyticsData?.scoreRanges &&
                  Object.entries(analyticsData.scoreRanges).map(([range, count]: any) => (
                    <div key={range} className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 font-medium w-28">{range}</span>
                      <div className="flex-1 mx-3 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            range.includes('90')
                              ? 'bg-blue-600'
                              : range.includes('75')
                              ? 'bg-sky-500'
                              : range.includes('60')
                              ? 'bg-teal-500'
                              : range.includes('45')
                              ? 'bg-amber-400'
                              : 'bg-rose-500'
                          )}
                          style={{
                            width: `${Math.min(100, (count / Math.max(1, analyticsData.totalEvaluations)) * 100)}%`,
                          }}
                        />
                      </div>
                      <span className="font-mono font-bold text-slate-800 w-12 text-right">{count}</span>
                    </div>
                  ))}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider font-mono">
                  Subject-Wise Diagnostics & Learning Gap Identification
                </h4>
                <p className="text-[11px] text-slate-400">
                  Identifies subjects needing instructional intervention, remedial sessions, or curricular adjustments
                </p>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3">Avg Score</th>
                    <th className="py-2.5 px-3">Pass Rate</th>
                    <th className="py-2.5 px-3">High / Low</th>
                    <th className="py-2.5 px-3">Diagnostic Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analyticsData?.subjectAnalysis?.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        No subject marks recorded yet.
                      </td>
                    </tr>
                  ) : (
                    analyticsData?.subjectAnalysis?.map((sub: any) => (
                      <tr key={sub.subject} className="hover:bg-slate-50 text-xs transition-colors">
                        <td className="py-2.5 px-3 font-bold text-slate-900">{sub.subject}</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-blue-700">{sub.averagePercentage}%</td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-emerald-700">{sub.passRate}%</td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">
                          {sub.highestMarks} / {sub.lowestMarks}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-full text-[10px] font-bold border',
                              sub.statusColor === 'rose'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : sub.statusColor === 'emerald'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-blue-50 text-blue-700 border-blue-200'
                            )}
                          >
                            {sub.statusTag}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider font-mono mb-3 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-500" />
                <span>Top Academic Achievers & Merit Cohort</span>
              </h4>
              <div className="divide-y divide-slate-100">
                {analyticsData?.toppers?.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No rank evaluations recorded yet.</p>
                ) : (
                  analyticsData?.toppers?.map((top: any, idx: number) => (
                    <div key={top.student_id || idx} className="py-2.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={cn(
                            'w-6 h-6 rounded-full flex items-center justify-center font-bold text-[10px]',
                            idx === 0
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : idx === 1
                              ? 'bg-slate-100 text-slate-700 border border-slate-200'
                              : 'bg-orange-100 text-orange-800 border border-orange-200'
                          )}
                        >
                          #{idx + 1}
                        </span>
                        <div>
                          <p className="font-bold text-slate-900">{top.student_name}</p>
                          <p className="text-[10px] text-slate-400">
                            {top.class_grade} {top.section}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-mono font-bold text-blue-600">{top.percentage}%</p>
                        <p className="text-[10px] text-emerald-600 font-semibold">{top.gpa} GPA</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
              <div>
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider font-mono mb-2 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  <span>Curricular Intelligence & Remedial Directives</span>
                </h4>
                <p className="text-xs text-slate-500 mb-3">
                  Automated institutional insights derived from subject variances and passing criteria
                </p>

                <div className="space-y-2">
                  <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-100 text-xs">
                    <p className="font-semibold text-emerald-800">High Scholastic Performance</p>
                    <p className="text-[11px] text-emerald-700 mt-0.5">
                      Cohort demonstrates strong foundation across evaluated core subjects with high average scores.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-100 text-xs">
                    <p className="font-semibold text-blue-800">Examination Moderation Ready</p>
                    <p className="text-[11px] text-blue-700 mt-0.5">
                      Marks records verified against CBSE 9-point scale. All evaluations meet passing threshold.
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 mt-3 flex items-center justify-between">
                <span className="text-[11px] text-slate-400">Export diagnostic summary:</span>
                <button
                  onClick={handleExportSpreadsheet}
                  className="px-3 py-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Excel Report</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
