'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  CreditCard,
  Plus,
  Search,
  RefreshCw,
  CheckCircle2,
  Clock,
  Receipt,
  Layers,
  Users,
  X,
  IndianRupee,
  Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';

interface FeeReceipt {
  id: string;
  student_id: string;
  student_code: string;
  student_name?: string;
  class_grade?: string;
  section?: string;
  roll_number?: string;
  receipt_number: string;
  title: string;
  term: string;
  payment_date: string;
  payment_mode: string;
  transaction_id?: string;
  amount_paid: number;
  payment_status: string;
}

interface FeeStudent {
  id: string;
  student_code: string;
  full_name: string;
  class_id?: string | null;
  class_grade?: string | null;
  section?: string | null;
  roll_number?: string | null;
  fee_status: string;
  fee_amount_due: number;
  fee_amount_paid: number;
}

interface FeeStructure {
  id: string;
  class_id?: string | null;
  class_grade: string;
  class_label?: string | null;
  section?: string | null;
  academic_year: string;
  tuition_fee: number;
  development_fee: number;
  laboratory_fee: number;
  library_fee: number;
  sports_activity_fee: number;
  total_annual_fee: number;
}

interface ClassRow {
  id: string;
  class_grade: string;
  section: string;
  class_label?: string;
  academic_year: string;
}

type FeesTab = 'receipts' | 'balances' | 'structures';

export default function FeesModulePage() {
  const { institution } = useInstitution();
  const { showToast } = useToast();

  const [tab, setTab] = useState<FeesTab>('receipts');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [receipts, setReceipts] = useState<FeeReceipt[]>([]);
  const [students, setStudents] = useState<FeeStudent[]>([]);
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [summary, setSummary] = useState({
    totalCollected: 0,
    totalDue: 0,
    paidCount: 0,
    dueCount: 0,
    receiptsCount: 0,
  });

  // Payment Modal
  const [isPayOpen, setIsPayOpen] = useState(false);
  const [isSubmittingPay, setIsSubmittingPay] = useState(false);
  const [payForm, setPayForm] = useState({
    student_id: '',
    amount_paid: '',
    payment_mode: 'UPI',
    transaction_id: '',
    title: 'Tuition Fee',
    term: 'Term 1',
  });

  // Structure Modal
  const [isStructOpen, setIsStructOpen] = useState(false);
  const [isSavingStruct, setIsSavingStruct] = useState(false);
  const [structForm, setStructForm] = useState({
    class_id: '',
    academic_year: '2026-2027',
    tuition_fee: '0',
    development_fee: '0',
    laboratory_fee: '0',
    library_fee: '0',
    sports_activity_fee: '0',
    applyToStudents: false,
  });

  const loadFees = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/fees');
      const data = await res.json();
      if (data.success) {
        setReceipts(data.receipts || []);
        setStudents(data.students || []);
        setStructures(data.feeStructures || []);
        setClasses(data.classes || []);
        if (data.summary) setSummary(data.summary);
        if ((data.classes || []).length > 0 && !structForm.class_id) {
          setStructForm((prev) => ({
            ...prev,
            class_id: data.classes[0].id,
            academic_year: data.classes[0].academic_year || '2026-2027',
          }));
        }
      }
    } catch (err) {
      console.error('Failed to load fees:', err);
      showToast('Failed to load fees', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFees();
  }, [institution?.id]);

  const openPayModal = (student?: FeeStudent) => {
    setPayForm({
      student_id: student?.id || students[0]?.id || '',
      amount_paid: student && Number(student.fee_amount_due) > 0 ? String(student.fee_amount_due) : '',
      payment_mode: 'UPI',
      transaction_id: '',
      title: 'Tuition Fee',
      term: 'Term 1',
    });
    setIsPayOpen(true);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === payForm.student_id);
    const amt = Number(payForm.amount_paid);
    if (!stu || !amt || amt <= 0) {
      showToast('Select student and valid amount', 'error');
      return;
    }

    try {
      setIsSubmittingPay(true);
      const res = await fetch('/api/institution/fees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'record_payment',
          student_id: stu.id,
          student_code: stu.student_code,
          amount_paid: amt,
          payment_mode: payForm.payment_mode,
          transaction_id: payForm.transaction_id,
          title: payForm.title,
          term: payForm.term,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Payment failed');
      }
      showToast(`Receipt ${data.receipt?.receipt_number || ''} recorded`, 'success');
      setIsPayOpen(false);
      loadFees();
    } catch (err: any) {
      showToast(err.message || 'Payment failed', 'error');
    } finally {
      setIsSubmittingPay(false);
    }
  };

  const handleSaveStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!structForm.class_id) {
      showToast('Select class', 'error');
      return;
    }

    const tuition = Number(structForm.tuition_fee) || 0;
    const development = Number(structForm.development_fee) || 0;
    const lab = Number(structForm.laboratory_fee) || 0;
    const library = Number(structForm.library_fee) || 0;
    const sports = Number(structForm.sports_activity_fee) || 0;
    const total = tuition + development + lab + library + sports;

    try {
      setIsSavingStruct(true);
      const res = await fetch('/api/institution/fees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_structure',
          class_id: structForm.class_id,
          academic_year: structForm.academic_year,
          tuition_fee: tuition,
          development_fee: development,
          laboratory_fee: lab,
          library_fee: library,
          sports_activity_fee: sports,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save structure');
      }

      if (structForm.applyToStudents) {
        await fetch('/api/institution/fees', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'apply_class_dues',
            class_id: structForm.class_id,
            amount: total,
          }),
        });
      }

      showToast('Fee structure saved', 'success');
      setIsStructOpen(false);
      loadFees();
    } catch (err: any) {
      showToast(err.message || 'Save failed', 'error');
    } finally {
      setIsSavingStruct(false);
    }
  };

  const q = search.toLowerCase().trim();

  const filteredReceipts = useMemo(
    () =>
      receipts.filter(
        (r) =>
          !q ||
          r.receipt_number?.toLowerCase().includes(q) ||
          r.student_name?.toLowerCase().includes(q) ||
          r.student_code?.toLowerCase().includes(q) ||
          r.title?.toLowerCase().includes(q)
      ),
    [receipts, q]
  );

  const filteredStudents = useMemo(
    () =>
      students.filter(
        (s) =>
          !q ||
          s.full_name?.toLowerCase().includes(q) ||
          s.student_code?.toLowerCase().includes(q) ||
          s.class_grade?.toLowerCase().includes(q)
      ),
    [students, q]
  );

  return (
    <div className="space-y-5 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Fees</h1>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-[#185adb] border border-sky-200">
            {summary.receiptsCount} Receipts
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadFees}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
          </button>
          <button
            onClick={() => setIsStructOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-[#185adb]" />
            <span>Class Structure</span>
          </button>
          <button
            onClick={() => openPayModal()}
            className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record Payment</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Collected</span>
          <div className="text-2xl font-black text-emerald-600 mt-1">
            ₹{summary.totalCollected.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Pending Due</span>
          <div className="text-2xl font-black text-rose-600 mt-1">
            ₹{summary.totalDue.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Cleared</span>
          <div className="text-2xl font-black text-slate-900 mt-1">{summary.paidCount}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">With Dues</span>
          <div className="text-2xl font-black text-amber-600 mt-1">{summary.dueCount}</div>
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-white border border-slate-200 rounded-xl shadow-2xs">
          <button
            onClick={() => setTab('receipts')}
            className={cn(
              'px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer',
              tab === 'receipts' ? 'bg-[#185adb] text-white' : 'text-slate-600 hover:bg-slate-50'
            )}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>Receipts</span>
          </button>
          <button
            onClick={() => setTab('balances')}
            className={cn(
              'px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer',
              tab === 'balances' ? 'bg-[#185adb] text-white' : 'text-slate-600 hover:bg-slate-50'
            )}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Balances</span>
          </button>
          <button
            onClick={() => setTab('structures')}
            className={cn(
              'px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer',
              tab === 'structures' ? 'bg-[#185adb] text-white' : 'text-slate-600 hover:bg-slate-50'
            )}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Structures</span>
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
            className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-[#185adb]"
          />
        </div>
      </div>

      {/* Main Content */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-x-auto">
        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#185adb] mb-2" />
            <span>Loading...</span>
          </div>
        ) : tab === 'receipts' ? (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase bg-slate-50/70">
                <th className="py-3 px-4">Receipt</th>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Class</th>
                <th className="py-3 px-4">Title</th>
                <th className="py-3 px-4">Mode</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredReceipts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    No receipts
                  </td>
                </tr>
              ) : (
                filteredReceipts.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-mono font-bold text-[#185adb]">{r.receipt_number}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{r.student_name || r.student_code}</div>
                      <div className="text-[11px] text-slate-400 font-mono">{r.student_code}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {r.class_grade ? `${r.class_grade}${r.section ? `-${r.section}` : ''}` : 'Unassigned'}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{r.title}</td>
                    <td className="py-3 px-4 text-slate-500">{r.payment_mode}</td>
                    <td className="py-3 px-4 font-bold text-emerald-600">
                      ₹{Number(r.amount_paid || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-500 font-mono">
                      {r.payment_date ? String(r.payment_date).slice(0, 10) : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : tab === 'balances' ? (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase bg-slate-50/70">
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Class</th>
                <th className="py-3 px-4">Paid</th>
                <th className="py-3 px-4">Due</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    No students
                  </td>
                </tr>
              ) : (
                filteredStudents.map((s) => {
                  const due = Number(s.fee_amount_due || 0);
                  const paid = Number(s.fee_amount_paid || 0);
                  const isPaid = due <= 0 && String(s.fee_status).toLowerCase() === 'paid';
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{s.full_name}</div>
                        <div className="text-[11px] text-slate-400 font-mono">{s.student_code}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {s.class_grade ? `${s.class_grade}${s.section ? `-${s.section}` : ''}` : 'Unassigned'}
                      </td>
                      <td className="py-3 px-4 font-bold text-emerald-600">₹{paid.toLocaleString('en-IN')}</td>
                      <td className="py-3 px-4 font-bold text-rose-600">₹{due.toLocaleString('en-IN')}</td>
                      <td className="py-3 px-4">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold',
                            isPaid ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          )}
                        >
                          {isPaid ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          <span>{isPaid ? 'Paid' : 'Due'}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => openPayModal(s)}
                          className="px-3 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#185adb] font-bold text-[11px] cursor-pointer"
                        >
                          Collect
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase bg-slate-50/70">
                <th className="py-3 px-4">Class</th>
                <th className="py-3 px-4">Session</th>
                <th className="py-3 px-4">Tuition</th>
                <th className="py-3 px-4">Development</th>
                <th className="py-3 px-4">Lab</th>
                <th className="py-3 px-4">Library</th>
                <th className="py-3 px-4">Sports</th>
                <th className="py-3 px-4 text-right">Total Annual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {structures.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No fee structures
                  </td>
                </tr>
              ) : (
                structures.map((fs) => (
                  <tr key={fs.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {fs.class_label || `${fs.class_grade}${fs.section ? `-${fs.section}` : ''}`}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{fs.academic_year}</td>
                    <td className="py-3 px-4 font-mono">₹{Number(fs.tuition_fee || 0).toLocaleString('en-IN')}</td>
                    <td className="py-3 px-4 font-mono">₹{Number(fs.development_fee || 0).toLocaleString('en-IN')}</td>
                    <td className="py-3 px-4 font-mono">₹{Number(fs.laboratory_fee || 0).toLocaleString('en-IN')}</td>
                    <td className="py-3 px-4 font-mono">₹{Number(fs.library_fee || 0).toLocaleString('en-IN')}</td>
                    <td className="py-3 px-4 font-mono">₹{Number(fs.sports_activity_fee || 0).toLocaleString('en-IN')}</td>
                    <td className="py-3 px-4 text-right font-black text-[#185adb]">
                      ₹{Number(fs.total_annual_fee || 0).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Record Payment Modal */}
      {isPayOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl w-full max-w-md border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#185adb]" />
                <h3 className="text-sm font-bold text-slate-900">Record Payment</h3>
              </div>
              <button onClick={() => setIsPayOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Student</label>
                <select
                  required
                  value={payForm.student_id}
                  onChange={(e) => setPayForm({ ...payForm, student_id: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                >
                  <option value="">Select Student</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.student_code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={payForm.amount_paid}
                    onChange={(e) => setPayForm({ ...payForm, amount_paid: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Mode</label>
                  <select
                    value={payForm.payment_mode}
                    onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Card">Card</option>
                    <option value="Razorpay">Razorpay</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Title</label>
                  <input
                    type="text"
                    value={payForm.title}
                    onChange={(e) => setPayForm({ ...payForm, title: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Term</label>
                  <input
                    type="text"
                    value={payForm.term}
                    onChange={(e) => setPayForm({ ...payForm, term: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Transaction Ref</label>
                <input
                  type="text"
                  value={payForm.transaction_id}
                  onChange={(e) => setPayForm({ ...payForm, transaction_id: e.target.value })}
                  placeholder="Optional"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPayOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPay}
                  className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <IndianRupee className="w-3.5 h-3.5" />
                  <span>{isSubmittingPay ? 'Saving...' : 'Confirm'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fee Structure Modal */}
      {isStructOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl w-full max-w-md border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#185adb]" />
                <h3 className="text-sm font-bold text-slate-900">Fee Structure</h3>
              </div>
              <button onClick={() => setIsStructOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStructure} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Class</label>
                  <select
                    required
                    value={structForm.class_id}
                    onChange={(e) => setStructForm({ ...structForm, class_id: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    <option value="">Select Class</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.class_label || `${c.class_grade}-${c.section}`}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Session</label>
                  <input
                    type="text"
                    required
                    value={structForm.academic_year}
                    onChange={(e) => setStructForm({ ...structForm, academic_year: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tuition Fee</label>
                  <input
                    type="number"
                    min="0"
                    value={structForm.tuition_fee}
                    onChange={(e) => setStructForm({ ...structForm, tuition_fee: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Development</label>
                  <input
                    type="number"
                    min="0"
                    value={structForm.development_fee}
                    onChange={(e) => setStructForm({ ...structForm, development_fee: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Laboratory</label>
                  <input
                    type="number"
                    min="0"
                    value={structForm.laboratory_fee}
                    onChange={(e) => setStructForm({ ...structForm, laboratory_fee: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Library</label>
                  <input
                    type="number"
                    min="0"
                    value={structForm.library_fee}
                    onChange={(e) => setStructForm({ ...structForm, library_fee: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Sports &amp; Activity</label>
                  <input
                    type="number"
                    min="0"
                    value={structForm.sports_activity_fee}
                    onChange={(e) => setStructForm({ ...structForm, sports_activity_fee: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={structForm.applyToStudents}
                  onChange={(e) => setStructForm({ ...structForm, applyToStudents: e.target.checked })}
                  className="rounded border-slate-300"
                />
                <span className="font-semibold text-slate-700">Apply total to enrolled students</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsStructOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingStruct}
                  className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {isSavingStruct ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
