'use client';

import React from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  GraduationCap,
  Key,
  Mail,
  Save,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type DrawerTab = 'finance' | 'academics' | 'dossier' | 'credentials';

export interface StudentDrawerForm {
  full_name: string;
  student_email: string;
  class_grade: string;
  section: string;
  roll_number: string;
  gender: string;
  dob: string;
  blood_group: string;
  parent_name: string;
  parent_phone: string;
  parent_email: string;
  emergency_contact: string;
  address: string;
  fee_status: string;
  fee_amount_due: number;
  fee_amount_paid: number;
  status: string;
  house: string;
  recordPaymentAmount: string;
  recordPaymentMode: string;
  recordPaymentReceipt: string;
}

export interface StudentQuickDrawerProps {
  student: any | null;
  drawerTab: DrawerTab;
  setDrawerTab: (tab: DrawerTab) => void;
  drawerForm: StudentDrawerForm;
  setDrawerForm: React.Dispatch<React.SetStateAction<StudentDrawerForm>>;
  uniqueClasses: string[];
  uniqueSections: string[];
  copiedField: string | null;
  copyToClipboard: (text: string, field: string) => void;
  isResendingEmail: boolean;
  handleResendCredentials: () => void;
  isSavingDrawer: boolean;
  handleSaveDrawer: () => void;
  closeDrawer: () => void;
}

export function StudentQuickDrawer({
  student,
  drawerTab,
  setDrawerTab,
  drawerForm,
  setDrawerForm,
  uniqueClasses,
  uniqueSections,
  copiedField,
  copyToClipboard,
  isResendingEmail,
  handleResendCredentials,
  isSavingDrawer,
  handleSaveDrawer,
  closeDrawer,
}: StudentQuickDrawerProps) {
  if (!student) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      <div
        onClick={closeDrawer}
        className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-xl bg-white shadow-2xl border-l border-slate-200 flex flex-col animate-in slide-in-from-right duration-200">
          {/* Drawer Header */}
          <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white font-bold text-base flex items-center justify-center shrink-0 shadow-sm">
                {student.full_name?.charAt(0) || 'S'}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900 leading-tight">
                    {student.full_name}
                  </h2>
                  <span className="font-mono text-[11px] font-bold text-[#185adb] bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded">
                    {student.student_code}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {student.class_grade ? `${student.class_grade}-${student.section} • Roll #${student.roll_number || '—'}` : 'Unassigned'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <Link
                href={`/institution/students/${student.id}`}
                className="p-2 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors"
                title="Open Full Profile Page"
              >
                <ExternalLink className="w-4 h-4" />
              </Link>
              <button
                onClick={closeDrawer}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Multi-Screen Navigation Tabs */}
          <div className="flex items-center border-b border-slate-200 px-4 bg-white shrink-0 overflow-x-auto">
            <button
              onClick={() => setDrawerTab('finance')}
              className={cn(
                'px-3.5 py-2.5 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap',
                drawerTab === 'finance'
                  ? 'border-emerald-600 text-emerald-700 bg-emerald-50/30'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              )}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Finance &amp; Fees</span>
            </button>

            <button
              onClick={() => setDrawerTab('academics')}
              className={cn(
                'px-3.5 py-2.5 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap',
                drawerTab === 'academics'
                  ? 'border-blue-600 text-blue-700 bg-blue-50/30'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              )}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Class &amp; Roll</span>
            </button>

            <button
              onClick={() => setDrawerTab('dossier')}
              className={cn(
                'px-3.5 py-2.5 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap',
                drawerTab === 'dossier'
                  ? 'border-indigo-600 text-indigo-700 bg-indigo-50/30'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              )}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Student Bio Dossier</span>
            </button>

            <button
              onClick={() => setDrawerTab('credentials')}
              className={cn(
                'px-3.5 py-2.5 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap',
                drawerTab === 'credentials'
                  ? 'border-amber-600 text-amber-700 bg-amber-50/30'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              )}
            >
              <Key className="w-3.5 h-3.5" />
              <span>Credentials &amp; Gmail</span>
            </button>
          </div>

          {/* Drawer Content Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {drawerTab === 'finance' && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-gradient-to-br from-emerald-50/80 to-teal-50/40 border border-emerald-200/80 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider block">
                      Current Fee Status
                    </span>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={cn(
                        'px-2 py-0.5 rounded-full text-xs font-bold',
                        drawerForm.fee_status === 'paid' && drawerForm.fee_amount_due <= 0
                          ? 'bg-emerald-600 text-white'
                          : drawerForm.fee_amount_due > 0
                          ? 'bg-rose-600 text-white'
                          : 'bg-amber-600 text-white'
                      )}>
                        {drawerForm.fee_status === 'paid' && drawerForm.fee_amount_due <= 0
                          ? 'Paid (Cleared)'
                          : drawerForm.fee_status === 'partial'
                          ? 'Partial'
                          : drawerForm.fee_amount_due > 0
                          ? 'Outstanding Due'
                          : 'Unpaid'}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-slate-500 block">Total Due Balance</span>
                    <span className="text-xl font-bold font-mono text-rose-600">
                      ₹{drawerForm.fee_amount_due.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Fee Status</label>
                    <select
                      value={drawerForm.fee_status}
                      onChange={(e) => setDrawerForm((prev) => ({ ...prev, fee_status: e.target.value }))}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                    >
                      <option value="unpaid">Unpaid</option>
                      <option value="due">Due</option>
                      <option value="partial">Partial</option>
                      <option value="paid">Paid</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Outstanding Due (₹)</label>
                    <input
                      type="number"
                      value={drawerForm.fee_amount_due}
                      onChange={(e) => setDrawerForm((prev) => ({ ...prev, fee_amount_due: parseFloat(e.target.value) || 0 }))}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold font-mono"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Record Offline / Cash / UPI Payment</span>
                  </h4>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <label className="block text-slate-500 text-[11px] font-medium mb-1">Amount (₹)</label>
                      <input
                        type="number"
                        value={drawerForm.recordPaymentAmount}
                        onChange={(e) => setDrawerForm((prev) => ({ ...prev, recordPaymentAmount: e.target.value }))}
                        placeholder="e.g. 5000"
                        className="w-full p-2 bg-white border border-slate-200 rounded-lg text-slate-800 font-mono font-semibold"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-500 text-[11px] font-medium mb-1">Payment Mode</label>
                      <select
                        value={drawerForm.recordPaymentMode}
                        onChange={(e) => setDrawerForm((prev) => ({ ...prev, recordPaymentMode: e.target.value }))}
                        className="w-full p-2 bg-white border border-slate-200 rounded-lg text-slate-800 font-semibold"
                      >
                        <option value="UPI">UPI / QR</option>
                        <option value="Cash">Cash</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Cheque">Cheque</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-500 text-[11px] font-medium mb-1">Receipt Ref #</label>
                      <input
                        type="text"
                        value={drawerForm.recordPaymentReceipt}
                        onChange={(e) => setDrawerForm((prev) => ({ ...prev, recordPaymentReceipt: e.target.value }))}
                        className="w-full p-2 bg-white border border-slate-200 rounded-lg text-slate-800 font-mono"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-800 mb-2">Payment History Ledger</h4>
                  {(!student.fee_history || student.fee_history.length === 0) ? (
                    <p className="text-xs text-slate-400 p-3 bg-slate-50 rounded-lg text-center">
                      No previous fee receipts logged for this student.
                    </p>
                  ) : (
                    <div className="border border-slate-200 rounded-lg overflow-hidden text-xs">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] font-semibold">
                          <tr>
                            <th className="p-2">Receipt #</th>
                            <th className="p-2">Amount</th>
                            <th className="p-2">Mode</th>
                            <th className="p-2">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {student.fee_history.map((rec: any, i: number) => (
                            <tr key={i} className="hover:bg-slate-50">
                              <td className="p-2 font-mono font-medium text-slate-700">{rec.receipt_number || 'N/A'}</td>
                              <td className="p-2 font-mono font-bold text-emerald-600">₹{(rec.amount || 0).toLocaleString('en-IN')}</td>
                              <td className="p-2">{rec.mode || 'Cash'}</td>
                              <td className="p-2 text-slate-400 text-[11px]">{rec.recorded_at ? new Date(rec.recorded_at).toLocaleDateString() : 'Recent'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {drawerTab === 'academics' && (
              <div className="space-y-4 text-xs">
                <div className="p-3 bg-blue-50/70 border border-blue-200/80 rounded-xl text-blue-900 flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Quickly shift class, section, roll number or academic house assignment.</span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Class / Grade</label>
                    <select
                      value={drawerForm.class_grade}
                      onChange={(e) => setDrawerForm((prev) => ({ ...prev, class_grade: e.target.value }))}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                    >
                      <option value="">Unassigned</option>
                      {uniqueClasses.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Section</label>
                    <select
                      value={drawerForm.section}
                      onChange={(e) => setDrawerForm((prev) => ({ ...prev, section: e.target.value }))}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                    >
                      <option value="">Unassigned</option>
                      {uniqueSections.map((s) => (
                        <option key={s} value={s}>Section {s}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Roll Number</label>
                    <input
                      type="text"
                      value={drawerForm.roll_number}
                      onChange={(e) => setDrawerForm((prev) => ({ ...prev, roll_number: e.target.value }))}
                      placeholder="e.g. 14"
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-mono font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">House / Cohort</label>
                    <select
                      value={drawerForm.house}
                      onChange={(e) => setDrawerForm((prev) => ({ ...prev, house: e.target.value }))}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                    >
                      <option value="None">None</option>
                      <option value="Red Phoenix">Red Phoenix</option>
                      <option value="Blue Neptune">Blue Neptune</option>
                      <option value="Green Pegasus">Green Pegasus</option>
                      <option value="Yellow Apollo">Yellow Apollo</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Enrollment Status</label>
                  <select
                    value={drawerForm.status}
                    onChange={(e) => setDrawerForm((prev) => ({ ...prev, status: e.target.value }))}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                  >
                    <option value="active">Active (Enrolled)</option>
                    <option value="inactive">Inactive / On Leave</option>
                    <option value="transferred">Transferred</option>
                    <option value="alumni">Alumni / Graduated</option>
                  </select>
                </div>
              </div>
            )}

            {drawerTab === 'dossier' && (
              <div className="space-y-4 text-xs">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Full Name (Locked)</label>
                  <input
                    type="text"
                    readOnly
                    value={drawerForm.full_name}
                    className="w-full p-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-600 font-semibold cursor-not-allowed"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Gender</label>
                    <select
                      value={drawerForm.gender}
                      onChange={(e) => setDrawerForm((prev) => ({ ...prev, gender: e.target.value }))}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Date of Birth</label>
                    <input
                      type="date"
                      value={drawerForm.dob}
                      onChange={(e) => setDrawerForm((prev) => ({ ...prev, dob: e.target.value }))}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Blood Group</label>
                    <select
                      value={drawerForm.blood_group}
                      onChange={(e) => setDrawerForm((prev) => ({ ...prev, blood_group: e.target.value }))}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                    >
                      {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-3 space-y-3">
                  <h4 className="font-bold text-slate-800">Parent / Guardian Contacts</h4>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-slate-500 font-medium mb-1">Guardian Name (Locked)</label>
                      <input
                        type="text"
                        readOnly
                        value={drawerForm.parent_name}
                        className="w-full p-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-600 cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-500 font-medium mb-1">Parent Phone (Locked)</label>
                      <input
                        type="text"
                        readOnly
                        value={drawerForm.parent_phone}
                        className="w-full p-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-600 font-mono cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-500 font-medium mb-1">Student Email (Locked)</label>
                      <input
                        type="email"
                        readOnly
                        value={drawerForm.student_email || drawerForm.parent_email}
                        className="w-full p-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-600 font-mono cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-500 font-medium mb-1">Emergency Phone</label>
                      <input
                        type="text"
                        value={drawerForm.emergency_contact}
                        onChange={(e) => setDrawerForm((prev) => ({ ...prev, emergency_contact: e.target.value }))}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-500 font-medium mb-1">Residential Address</label>
                    <textarea
                      rows={2}
                      value={drawerForm.address}
                      onChange={(e) => setDrawerForm((prev) => ({ ...prev, address: e.target.value }))}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 resize-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {drawerTab === 'credentials' && (
              <div className="space-y-4 text-xs">
                <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl text-amber-900 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Key className="w-4 h-4 text-amber-600 shrink-0" />
                    <div>
                      <span className="font-bold block">Alpha Portal Access Passkeys</span>
                      <span className="text-[11px] text-amber-700">Account login credentials for the student portal</span>
                    </div>
                  </div>
                  <span className={cn(
                    'px-2 py-0.5 rounded-full text-[10.5px] font-bold uppercase',
                    student.account_access?.email_dispatched
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-100 text-amber-800 border border-amber-200'
                  )}>
                    {student.account_access?.email_dispatched ? 'Gmail Delivered' : 'Pending Dispatch'}
                  </span>
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Primary Login (Registration ID)
                    </span>
                    <div className="flex items-center justify-between mt-1">
                      <span className="font-mono font-bold text-sm text-[#185adb]">
                        {student.account_access?.login_username || student.student_code}
                      </span>
                      <button
                        onClick={() =>
                          copyToClipboard(
                            student.account_access?.login_username || student.student_code,
                            'username'
                          )
                        }
                        className="p-1 text-slate-400 hover:text-blue-600 rounded"
                      >
                        {copiedField === 'username' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="border-t border-slate-200 pt-2.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Temporary Passkey
                    </span>
                    <div className="flex items-center justify-between mt-1">
                      <span className="font-mono font-bold text-sm text-slate-800 tracking-wider">
                        {student.account_access?.temporary_password || '******** (Encrypted)'}
                      </span>
                      {student.account_access?.temporary_password && (
                        <button
                          onClick={() => copyToClipboard(student.account_access?.temporary_password, 'password')}
                          className="p-1 text-slate-400 hover:text-blue-600 rounded"
                        >
                          {copiedField === 'password' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-slate-200 pt-2.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Alternate Login &amp; Delivery Gmail
                    </span>
                    <span className="font-mono font-semibold text-slate-700 block mt-1">
                      {student.student_email || student.parent_email || 'No email registered'}
                    </span>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                  <div className="text-slate-600">
                    <span className="font-bold block">One-Click Gmail Dispatch</span>
                    <span className="text-[11px] text-slate-400">Sends branded credential letter directly to their Gmail</span>
                  </div>
                  <button
                    disabled={isResendingEmail}
                    onClick={handleResendCredentials}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{isResendingEmail ? 'Sending...' : 'Send Gmail'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Drawer Footer */}
          <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={closeDrawer}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={isSavingDrawer}
              onClick={handleSaveDrawer}
              className="px-5 py-2 text-xs font-bold text-white bg-[#185adb] hover:bg-[#1344a8] rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
            >
              <Save className="w-4 h-4" />
              <span>{isSavingDrawer ? 'Saving Changes...' : 'Save & Apply'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
