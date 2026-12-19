'use client';

import React from 'react';
import {
  Download, Calendar, Clock, FileText, Check, History
} from 'lucide-react';

export function StaffHrAndPayrollTabs({
  activeTab,
  staff,
  attendance,
  leave,
  salary,
  setIsLeaveModalOpen,
  handleDownloadPayslip,
}: {
  activeTab: string;
  staff: any;
  attendance: any;
  leave: any;
  salary: any;
  setIsLeaveModalOpen: (open: boolean) => void;
  handleDownloadPayslip: (ps: any) => void;
}) {
  return (
    <>
        {/* ========================================================
            TAB 5: ATTENDANCE
           ======================================================== */}
        {activeTab === 'attendance_leave' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] text-slate-400 block">Overall Percentage</span>
                <span className="text-xl font-bold text-emerald-600 block mt-1">
                  {attendance.overall_percentage !== undefined && attendance.overall_percentage !== null
                    ? `${attendance.overall_percentage}%`
                    : '—'}
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5">Academic Session</span>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] text-slate-400 block">Present Days</span>
                <span className="text-xl font-bold text-slate-900 block mt-1">{attendance.present_days ?? 0}</span>
                <span className="text-[10px] text-slate-400 block mt-0.5">Total: {attendance.total_working_days ?? 0} working days</span>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] text-slate-400 block">Late Arrivals</span>
                <span className="text-xl font-bold text-slate-900 block mt-1">{attendance.late_arrivals ?? 0}</span>
                <span className="text-[10px] text-slate-400 block mt-0.5">Recorded check-ins</span>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] text-slate-400 block">Absent Days</span>
                <span className="text-xl font-bold text-slate-900 block mt-1">{attendance.absent_days ?? 0}</span>
                <span className="text-[10px] text-slate-400 block mt-0.5">Session record</span>
              </div>
            </div>

            {/* Daily Biometric Punch Log */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#185adb]" />
                <span>Daily Biometric Punch Register</span>
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-400 font-semibold uppercase text-[10px]">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Check-in Time</th>
                      <th className="py-2.5 px-3">Check-out Time</th>
                      <th className="py-2.5 px-3">Shift Hours</th>
                      <th className="py-2.5 px-3 text-right">Punctuality Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(attendance.recent_punches || []).length > 0 ? (
                      (attendance.recent_punches || []).map((punch: any, idx: number) => (
                        <tr key={idx}>
                          <td className="py-2.5 px-3 font-semibold text-slate-800">{punch.date}</td>
                          <td className="py-2.5 px-3 font-mono text-emerald-700">{punch.check_in}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-600">{punch.check_out}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-500">{punch.shift_hours || '—'}</td>
                          <td className="py-2.5 px-3 text-right">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                              {punch.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400 text-xs italic">
                          No biometric check-in punches recorded for this staff member.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Monthly Summary */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
              <h3 className="text-sm font-bold text-slate-900">Monthly Attendance History</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                {(attendance.monthly_summary || []).length > 0 ? (
                  (attendance.monthly_summary || []).map((m: any, idx: number) => (
                    <div key={idx} className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-slate-800">{m.month}</span>
                        <span className="font-bold text-[#185adb]">{m.rate}</span>
                      </div>
                      <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                        <div className="bg-[#185adb] h-full rounded-full" style={{ width: m.rate }} />
                      </div>
                      <span className="text-[10px] text-slate-400 block">{m.present} Present • {m.absent} Absent</span>
                    </div>
                  ))
                ) : (
                  <div className="col-span-3 py-6 text-center text-slate-400 text-xs italic">
                    No monthly attendance summaries computed yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 6: LEAVE
           ======================================================== */}
        {activeTab === 'attendance_leave' && (
          <div className="space-y-6">
            {/* Balances */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] text-slate-400 block">Casual Leave (CL)</span>
                <span className="text-2xl font-bold text-[#185adb] block mt-1">
                  {leave.casual_leave_balance !== undefined && leave.casual_leave_balance !== null ? `${leave.casual_leave_balance} Days` : '—'}
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5">Annual casual allocation</span>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] text-slate-400 block">Medical Leave (ML)</span>
                <span className="text-2xl font-bold text-emerald-600 block mt-1">
                  {leave.medical_leave_balance !== undefined && leave.medical_leave_balance !== null ? `${leave.medical_leave_balance} Days` : '—'}
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5">With doctor certificate</span>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] text-slate-400 block">Earned Leave (EL)</span>
                <span className="text-2xl font-bold text-[#185adb] block mt-1">
                  {leave.earned_leave_balance !== undefined && leave.earned_leave_balance !== null ? `${leave.earned_leave_balance} Days` : '—'}
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5">Carried forward eligible</span>
              </div>
            </div>

            {/* Applications Table */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#185adb]" />
                  <span>Leave Applications & Approvals</span>
                </h3>
                <button
                  onClick={() => setIsLeaveModalOpen(true)}
                  className="px-3 py-1.5 text-xs font-semibold text-[#185adb] bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors"
                >
                  Apply Leave on Behalf
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-400 font-semibold uppercase text-[10px]">
                      <th className="py-2.5 px-3">Application ID</th>
                      <th className="py-2.5 px-3">Leave Type</th>
                      <th className="py-2.5 px-3">Dates</th>
                      <th className="py-2.5 px-3">Days</th>
                      <th className="py-2.5 px-3">Reason</th>
                      <th className="py-2.5 px-3">Substitute Teacher</th>
                      <th className="py-2.5 px-3 text-right">Approval Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(leave.recent_applications || []).length > 0 ? (
                      (leave.recent_applications || []).map((app: any, idx: number) => (
                        <tr key={idx}>
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-700">{app.id}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-800">{app.type}</td>
                          <td className="py-2.5 px-3 text-slate-600">{app.dates}</td>
                          <td className="py-2.5 px-3 font-medium text-slate-700">{app.days} Day</td>
                          <td className="py-2.5 px-3 text-slate-500 max-w-xs">{app.reason}</td>
                          <td className="py-2.5 px-3 text-[#185adb] text-[11px]">{app.substitute}</td>
                          <td className="py-2.5 px-3 text-right">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                              {app.status} by {app.approved_by}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400 text-xs italic">
                          No leave applications submitted by this staff member.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 7: SALARY & PAYROLL
           ======================================================== */}
        {activeTab === 'payroll_docs' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Earnings Breakdown */}
              <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-emerald-700">
                  Monthly Gross Earnings
                </h3>
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Base Salary</span>
                    <span className="font-semibold text-slate-800">₹{Number(salary.base_salary ?? staff.monthly_salary ?? 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">House Rent Allowance (HRA)</span>
                    <span className="font-semibold text-slate-800">₹{Number(salary.hra || 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Travel / Conveyance</span>
                    <span className="font-semibold text-slate-800">₹{Number(salary.travel_allowance || 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Special Teaching Allowance</span>
                    <span className="font-semibold text-slate-800">₹{Number(salary.special_allowance || 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-2 font-bold text-sm text-slate-900 border-t border-slate-200">
                    <span>Total Gross Salary</span>
                    <span>₹{Number(salary.monthly_gross ?? staff.monthly_salary ?? 0).toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>

              {/* Deductions Breakdown */}
              <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-rose-700">
                  Statutory Deductions
                </h3>
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Provident Fund (PF)</span>
                    <span className="font-semibold text-slate-800">₹{Number(salary.pf_deduction || 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Professional Tax (PT)</span>
                    <span className="font-semibold text-slate-800">₹{Number(salary.professional_tax || 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Income Tax (TDS)</span>
                    <span className="font-semibold text-slate-800">₹{Number(salary.tds_deduction || 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-2 font-bold text-sm text-rose-600 border-t border-slate-200">
                    <span>Total Deductions</span>
                    <span>
                      ₹{(Number(salary.pf_deduction || 0) + Number(salary.professional_tax || 0) + Number(salary.tds_deduction || 0)).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Net Payout Card */}
              <div className="bg-gradient-to-br from-[#185adb] to-[#1344a8] rounded-2xl p-5 text-white flex flex-col justify-between shadow-md">
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-sky-200 block">Monthly Net Take-Home</span>
                  <div className="text-xl font-bold mt-1">
                    {salary.net_salary !== undefined && salary.net_salary !== null
                      ? `₹${Number(salary.net_salary).toLocaleString('en-IN')}`
                      : staff.monthly_salary
                      ? `₹${Number(staff.monthly_salary).toLocaleString('en-IN')}`
                      : 'Not configured'}
                  </div>
                  <span className="text-xs text-sky-200 block mt-1">Monthly Institutional Payroll</span>
                </div>

                <div className="pt-4 border-t border-[#185adb]/40 space-y-1.5 text-xs">
                  <div className="flex justify-between text-sky-100">
                    <span>Payment Channel:</span>
                    <span className="font-semibold">{salary.payment_method || 'Not specified'}</span>
                  </div>
                  <div className="flex justify-between text-sky-100">
                    <span>Account Number:</span>
                    <span className="font-mono font-semibold">{salary.account_number || 'Not linked'}</span>
                  </div>
                  <div className="flex justify-between text-sky-100">
                    <span>Last Paid:</span>
                    <span className="font-semibold">{salary.last_paid_date || 'No payout yet'}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Payslips History */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#185adb]" />
                <span>Payslip & Disbursement History</span>
              </h3>

              <div className="divide-y divide-slate-100 text-xs">
                {(salary.payslips || []).length > 0 ? (
                  (salary.payslips || []).map((ps: any, idx: number) => (
                    <div key={idx} className="py-3 flex items-center justify-between">
                      <div>
                        <span className="font-bold text-slate-800 block text-sm">{ps.month}</span>
                        <span className="text-[11px] text-slate-400">Processed on {ps.date}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-slate-900 text-sm">{ps.amount}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700">
                          {ps.status}
                        </span>
                        <button
                          onClick={() => handleDownloadPayslip(ps)}
                          className="p-1.5 text-[#185adb] hover:bg-sky-50 rounded-lg"
                          title="Download PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-slate-400 text-xs italic">
                    No payroll disbursements or payslips generated yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

    </>
  );
}
