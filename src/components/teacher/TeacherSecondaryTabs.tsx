'use client';

import React, { useState } from 'react';
import { Calendar, Download, Loader2, Send } from 'lucide-react';

interface TeacherLeaveAndPayslipTabsProps {
  activeNav: string;
  teacher: any;
  institution?: any;
  leaveHistory?: any[];
  homeroomPendingLeaves?: any[];
  payslips?: any[];
  leaveForm: {
    leave_type: string;
    start_date: string;
    days_count: number;
    reason: string;
  };
  setLeaveForm: React.Dispatch<
    React.SetStateAction<{
      leave_type: string;
      start_date: string;
      days_count: number;
      reason: string;
    }>
  >;
  leaveSubmitting: boolean;
  leaveSubmitted: boolean;
  leaveError?: string | null;
  handleApplyLeave: (e: React.FormEvent) => void;
}

export function TeacherLeaveAndPayslipTabs({
  activeNav,
  teacher,
  institution,
  leaveHistory = [],
  homeroomPendingLeaves = [],
  payslips = [],
  leaveForm,
  setLeaveForm,
  leaveSubmitting,
  leaveSubmitted,
  leaveError,
  handleApplyLeave,
}: TeacherLeaveAndPayslipTabsProps) {
  const [selectedSlipId, setSelectedSlipId] = useState<string>('');
  if (activeNav === 'leave') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
          <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
            Leave Quota
          </span>
          <span className="text-[11px] font-medium text-slate-500">Live balance records</span>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-2xs">
            <div className="text-[9px] font-bold text-slate-400 uppercase">Casual Leave Balance</div>
            <div className="text-xl font-bold text-indigo-700 mt-0.5">
              {teacher?.leave_details?.casual_leave_balance !== undefined
                ? `${teacher.leave_details.casual_leave_balance} Days`
                : 'Not specified'}
            </div>
            <p className="text-[10px] text-slate-500 mt-0.5">Annual Casual Allocation</p>
          </div>

          <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-2xs">
            <div className="text-[9px] font-bold text-slate-400 uppercase">Earned Leave Balance</div>
            <div className="text-xl font-bold text-emerald-700 mt-0.5">
              {teacher?.leave_details?.earned_leave_balance !== undefined
                ? `${teacher.leave_details.earned_leave_balance} Days`
                : 'Not specified'}
            </div>
            <p className="text-[10px] text-slate-500 mt-0.5">Cumulative Earned</p>
          </div>

          <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-2xs">
            <div className="text-[9px] font-bold text-slate-400 uppercase">
              Medical Leave Balance
            </div>
            <div className="text-xl font-bold text-blue-700 mt-0.5">
              {teacher?.leave_details?.medical_leave_balance !== undefined
                ? `${teacher.leave_details.medical_leave_balance} Days`
                : 'Not specified'}
            </div>
            <p className="text-[10px] text-slate-500 mt-0.5">Medical Certification</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-6 bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs">
            <h3 className="text-xs font-bold text-slate-900 mb-3">
              Submit Faculty Leave Application
            </h3>
            <form onSubmit={handleApplyLeave} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Leave Type</label>
                  <select
                    value={leaveForm.leave_type}
                    onChange={(e) => setLeaveForm({ ...leaveForm, leave_type: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="Casual Leave">Casual Leave</option>
                    <option value="Earned Leave">Earned Leave</option>
                    <option value="Medical Leave">Medical Leave</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Days Count</label>
                  <input
                    type="number"
                    min="1"
                    max="14"
                    value={leaveForm.days_count}
                    onChange={(e) =>
                      setLeaveForm({ ...leaveForm, days_count: parseInt(e.target.value, 10) })
                    }
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Start Date</label>
                <input
                  type="date"
                  value={leaveForm.start_date}
                  onChange={(e) => setLeaveForm({ ...leaveForm, start_date: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Reason for Leave</label>
                <textarea
                  required
                  rows={2}
                  value={leaveForm.reason}
                  onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                  placeholder="State administrative purpose..."
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              {leaveError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                  {leaveError}
                </div>
              )}
              <button
                type="submit"
                disabled={leaveSubmitting}
                className="w-full py-2 rounded-lg font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs flex items-center justify-center gap-1.5"
              >
                {leaveSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                <span>
                  {leaveSubmitted ? 'Leave Application Submitted!' : 'Submit Leave Application'}
                </span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-6 bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs space-y-4">
            <div>
              <h3 className="text-xs font-bold text-slate-900 mb-2">
                Recent Punch-in Attendance Log
              </h3>
              <div className="divide-y divide-slate-100 text-xs">
                {(teacher?.attendance_stats?.recent_punches || []).length > 0 ? (
                  (teacher?.attendance_stats?.recent_punches || []).map((punch: any, idx: number) => (
                    <div key={idx} className="py-2 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-slate-900">{punch.date}</div>
                        <div className="text-[10px] text-slate-500">
                          In: {punch.check_in} • Out: {punch.check_out}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {punch.status}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="py-4 text-center text-slate-400 text-xs italic">
                    No recent punch-in attendance logs recorded.
                  </div>
                )}
              </div>
            </div>

            {leaveHistory.length > 0 && (
              <div className="pt-3 border-t border-slate-100">
                <h3 className="text-xs font-bold text-slate-900 mb-2">
                  My Leave Applications ({leaveHistory.length})
                </h3>
                <div className="divide-y divide-slate-100 text-xs max-h-48 overflow-y-auto">
                  {leaveHistory.map((app: any) => (
                    <div key={app.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {app.leave_type} • {app.days_count} day(s)
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {app.start_date}{app.reason ? ` — ${app.reason}` : ''}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                        {app.status || 'PENDING'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {homeroomPendingLeaves.length > 0 && (
              <div className="pt-3 border-t border-slate-100">
                <h3 className="text-xs font-bold text-slate-900 mb-2">
                  Homeroom Student Leave Requests ({homeroomPendingLeaves.length})
                </h3>
                <div className="divide-y divide-slate-100 text-xs max-h-44 overflow-y-auto">
                  {homeroomPendingLeaves.map((req: any) => (
                    <div key={req.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {req.applicant_name || req.applicant_code} • {req.days_count} day(s)
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {req.leave_type} • {req.start_date}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                        {req.status || 'PENDING'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (activeNav === 'payslip') {
    const activeSlip =
      payslips.find((p: any) => p.id === selectedSlipId) || payslips[0] || null;
    const rawSalary = teacher?.monthly_salary != null ? Number(teacher.monthly_salary) : null;
    const hasSlip = Boolean(activeSlip);
    const basicPay = hasSlip ? Number(activeSlip.basic_pay ?? activeSlip.basicPay ?? 0) : 0;
    const hra = hasSlip ? Number(activeSlip.hra ?? 0) : 0;
    const allowance = hasSlip ? Number(activeSlip.special_allowance ?? activeSlip.specialAllowance ?? 0) : 0;
    const deductions = hasSlip
      ? Number(activeSlip.pf_deduction ?? activeSlip.pfDeduction ?? 0) +
        Number(activeSlip.tax_deduction ?? activeSlip.taxDeduction ?? 0) +
        Number(activeSlip.other_deductions ?? activeSlip.otherDeductions ?? 0)
      : 0;
    const grossSalary = hasSlip ? basicPay + hra + allowance : (rawSalary && Number.isFinite(rawSalary) ? rawSalary : 0);
    const netSalary = hasSlip ? Number(activeSlip.net_salary ?? activeSlip.netSalary ?? Math.max(0, grossSalary - deductions)) : 0;
    const slipStatus = hasSlip ? String(activeSlip.payment_status || activeSlip.paymentStatus || 'PENDING') : 'No Slip Generated';
    const slipPeriod = hasSlip ? `${activeSlip.billing_month ?? activeSlip.billingMonth ?? ''} ${activeSlip.billing_year ?? activeSlip.billingYear ?? ''}`.trim() : '—';
    const schoolTitle = institution?.app_display_name || institution?.name || 'Institution';

    const handleDownloadSlip = () => {
      if (!activeSlip) return;
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>Payslip - ${teacher?.full_name || 'Faculty'}</title>
<style>body{font-family:system-ui,sans-serif;max-width:680px;margin:32px auto;color:#0f172a;padding:24px;border:1px solid #cbd5e1;border-radius:12px}h1{font-size:18px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{padding:8px;border-bottom:1px solid #e2e8f0;text-align:left;font-size:13px}.right{text-align:right;font-family:monospace}</style></head>
<body><h1>${schoolTitle} — Faculty Salary Slip</h1>
<p style="font-size:12px;color:#475569">Employee: <strong>${teacher?.full_name || 'Faculty'}</strong> (${teacher?.staff_code || 'N/A'}) • ${teacher?.designation || 'Faculty'} • Period: ${slipPeriod}</p>
<table><thead><tr><th>Component</th><th class="right">Amount (INR)</th></tr></thead><tbody>
<tr><td>Basic Salary</td><td class="right">₹${basicPay.toLocaleString('en-IN')}</td></tr>
<tr><td>House Rent Allowance (HRA)</td><td class="right">₹${hra.toLocaleString('en-IN')}</td></tr>
<tr><td>Special Allowance</td><td class="right">₹${allowance.toLocaleString('en-IN')}</td></tr>
<tr><td>Total Deductions</td><td class="right">-₹${deductions.toLocaleString('en-IN')}</td></tr>
<tr><th>Net Monthly Salary</th><th class="right">₹${netSalary.toLocaleString('en-IN')}</th></tr>
</tbody></table></body></html>`;
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `payslip_${(teacher?.staff_code || 'faculty').toLowerCase()}_${slipPeriod.replace(/\s+/g, '_').toLowerCase()}.html`;
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
              Compensation Ledger
            </span>
            {payslips.length > 1 && (
              <select
                value={activeSlip?.id || ''}
                onChange={(e) => setSelectedSlipId(e.target.value)}
                className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
              >
                {payslips.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.billing_month} {p.billing_year}
                  </option>
                ))}
              </select>
            )}
          </div>
          {activeSlip && (
            <button
              type="button"
              onClick={handleDownloadSlip}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>Download Slip</span>
            </button>
          )}
        </div>

        {!activeSlip ? (
          <div className="bg-white rounded-xl p-6 border border-slate-200/80 shadow-2xs text-center space-y-1.5">
            <p className="text-xs font-bold text-slate-800">No Salary Slips Issued Yet</p>
            <p className="text-[11px] text-slate-500">
              {grossSalary > 0
                ? `Contracted monthly salary on file: ₹${grossSalary.toLocaleString('en-IN')}. Monthly slips appear here once processed by payroll.`
                : 'Your institutional payroll slips will appear here once issued by administration.'}
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs space-y-4">
            <div className="p-4 rounded-xl bg-indigo-50/80 border border-indigo-100 flex items-center justify-between">
              <div>
                <div className="text-[9px] font-bold text-indigo-700 uppercase">
                  Net Monthly Salary • {slipPeriod}
                </div>
                <div className="text-2xl font-bold text-slate-900 mt-0.5 tabular-nums">
                  ₹{netSalary.toLocaleString('en-IN')}
                </div>
                {activeSlip.transaction_ref && (
                  <div className="text-[10px] text-slate-500 mt-0.5 font-mono">
                    Ref: {activeSlip.transaction_ref}
                  </div>
                )}
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 uppercase">
                {slipStatus}
              </span>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 divide-y divide-slate-100 text-xs">
              <div className="pb-2.5 flex justify-between">
                <span className="text-slate-500">Employee Code</span>
                <span className="font-semibold text-slate-800">
                  {teacher?.staff_code || 'Not specified'}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Department</span>
                <span className="font-semibold text-slate-800">
                  {teacher?.department || 'Not specified'}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Basic Salary</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  ₹{basicPay.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">House Rent Allowance (HRA)</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  ₹{hra.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Special Allowance</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  ₹{allowance.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Total Deductions</span>
                <span className="font-semibold text-rose-700 tabular-nums">
                  -₹{deductions.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="pt-2.5 flex justify-between font-bold text-slate-900 text-sm">
                <span>Net Monthly Salary</span>
                <span className="text-emerald-700 tabular-nums">
                  ₹{netSalary.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
}

interface TeacherCampusAndCommsTabsProps {
  activeNav: string;
  upcomingEvents: any[];
  notices: any[];
  classes: any[];
  broadcastTarget: string;
  setBroadcastTarget: (target: string) => void;
  broadcastMessage: string;
  setBroadcastMessage: (msg: string) => void;
  broadcastSending: boolean;
  broadcastSent: boolean;
  broadcastError?: string | null;
  handleSendBroadcast: (e: React.FormEvent) => void;
}

export function TeacherCampusAndCommsTabs({
  activeNav,
  upcomingEvents,
  notices,
  classes,
  broadcastTarget,
  setBroadcastTarget,
  broadcastMessage,
  setBroadcastMessage,
  broadcastSending,
  broadcastSent,
  broadcastError,
  handleSendBroadcast,
}: TeacherCampusAndCommsTabsProps) {
  if (activeNav === 'events') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
          <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
            Campus Milestone Schedule
          </span>
          <span className="text-[11px] text-slate-500 font-medium">Current Session</span>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs divide-y divide-slate-100">
          {upcomingEvents.map((evt) => (
            <div key={evt.id} className="py-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900">{evt.title}</h4>
                  <p className="text-[10px] text-slate-500">
                    {evt.subtitle} • {evt.category}
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-md">
                {evt.dateBadge}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (activeNav === 'notices') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
          <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
            {notices.length} Active Circulars
          </span>
          <span className="text-[11px] text-slate-500 font-medium">
            Directives &amp; Announcements
          </span>
        </div>

        <div className="space-y-3">
          {notices.map((n: any) => (
            <div
              key={n.id}
              className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs"
            >
              <div className="flex items-center justify-between mb-1">
                <span
                  className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                    n.priority === 'urgent'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                  }`}
                >
                  {n.priority?.toUpperCase() || 'GENERAL'}
                </span>
                <span className="text-[10px] text-slate-400">
                  {new Date(n.created_at).toLocaleDateString()}
                </span>
              </div>
              <h3 className="text-xs font-bold text-slate-900">{n.title}</h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.content}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (activeNav === 'communication') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
          <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
            Instant Class Broadcast
          </span>
          <span className="text-[11px] text-slate-500 font-medium">
            Dispatches notice to students &amp; parents
          </span>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs">
          <form onSubmit={handleSendBroadcast} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Target Class</label>
              <select
                value={broadcastTarget}
                onChange={(e) => setBroadcastTarget(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Notice Message</label>
              <textarea
                required
                rows={3}
                value={broadcastMessage}
                onChange={(e) => setBroadcastMessage(e.target.value)}
                placeholder="Type your circular or assignment reminder to students & parents..."
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            {broadcastError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                {broadcastError}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={broadcastSending}
                className="px-4 py-2 rounded-lg font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs flex items-center gap-1.5"
              >
                {broadcastSending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>
                  {broadcastSent ? 'Broadcast Published!' : 'Publish Broadcast'}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return null;
}
