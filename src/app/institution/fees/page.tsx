'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Search,
  RefreshCw,
  CheckCircle2,
  Clock,
  Receipt,
  Layers,
  Users,
  X,
  Loader2,
  Pencil,
  ChevronDown,
  AlertTriangle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { FloatingActionDock } from '@/components/institution/FloatingActionDock';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';
import OfficeFeePaymentModal from '@/components/institution/fees/OfficeFeePaymentModal';
import { FeeInstallmentsTab } from '@/components/institution/fees/FeeInstallmentsTab';
import { CashHandoverTab } from '@/components/institution/fees/CashHandoverTab';
import ModalPortal from '@/components/ui/ModalPortal';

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

type FeesTab = 'receipts' | 'balances' | 'structures' | 'installments' | 'handover';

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

  // Office Two-Step Payment Modal (ID/Email + DOB -> Student Card + Razorpay)
  const [isPayOpen, setIsPayOpen] = useState(false);
  const [payInitialIdentifier, setPayInitialIdentifier] = useState('');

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
    applyToStudents: true,
  });

  // Inline Structure Dropdown Breakdown Editor
  const [editingStructId, setEditingStructId] = useState<string | null>(null);
  const [inlineStructForm, setInlineStructForm] = useState({
    class_id: '',
    class_label: '',
    academic_year: '2026-2027',
    tuition_fee: '',
    development_fee: '',
    laboratory_fee: '',
    library_fee: '',
    sports_activity_fee: '',
    previous_total: 0,
    applyToStudents: true,
  });

  // Confirmation Modal Payload before Finalizing Fee Structure Update
  const [pendingStructConfirm, setPendingStructConfirm] = useState<{
    source: 'inline' | 'modal';
    class_id: string;
    class_label: string;
    academic_year: string;
    tuition_fee: number;
    development_fee: number;
    laboratory_fee: number;
    library_fee: number;
    sports_activity_fee: number;
    previous_total: number | null;
    apply_to_students: boolean;
  } | null>(null);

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

  const loadFeesRef = React.useRef(loadFees);
  loadFeesRef.current = loadFees;

  useEffect(() => {
    loadFeesRef.current();
  }, [institution?.id]);

  const openPayModal = (student?: FeeStudent) => {
    setPayInitialIdentifier(student?.student_code || '');
    setIsPayOpen(true);
  };

  const sanitizeFeeInput = (val: string) => {
    const cleaned = val.replace(/[^0-9.]/g, '');
    const parts = cleaned.split('.');
    return parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : cleaned;
  };

  const openInlineStructEditor = (fs: FeeStructure) => {
    if (editingStructId === fs.id) {
      setEditingStructId(null);
      return;
    }
    const matchedClass =
      classes.find((c) => c.id === fs.class_id) ||
      classes.find(
        (c) =>
          c.class_grade.toLowerCase() === String(fs.class_grade || '').toLowerCase() &&
          (!fs.section || c.section.toUpperCase() === String(fs.section || '').toUpperCase())
      ) ||
      classes.find((c) => c.class_grade.toLowerCase() === String(fs.class_grade || '').toLowerCase());

    setEditingStructId(fs.id);
    setInlineStructForm({
      class_id: fs.class_id || matchedClass?.id || '',
      class_label: fs.class_label || `${fs.class_grade}${fs.section ? `-${fs.section}` : ''}`,
      academic_year: fs.academic_year || '2026-2027',
      tuition_fee: Number(fs.tuition_fee || 0) ? String(Number(fs.tuition_fee)) : '',
      development_fee: Number(fs.development_fee || 0) ? String(Number(fs.development_fee)) : '',
      laboratory_fee: Number(fs.laboratory_fee || 0) ? String(Number(fs.laboratory_fee)) : '',
      library_fee: Number(fs.library_fee || 0) ? String(Number(fs.library_fee)) : '',
      sports_activity_fee: Number(fs.sports_activity_fee || 0) ? String(Number(fs.sports_activity_fee)) : '',
      previous_total: Number(fs.total_annual_fee || 0),
      applyToStudents: true,
    });
  };

  const requestInlineStructConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineStructForm.class_id) {
      showToast('Could not resolve class for this fee structure.', 'error');
      return;
    }
    setPendingStructConfirm({
      source: 'inline',
      class_id: inlineStructForm.class_id,
      class_label: inlineStructForm.class_label,
      academic_year: inlineStructForm.academic_year.trim() || '2026-2027',
      tuition_fee: Number(inlineStructForm.tuition_fee) || 0,
      development_fee: Number(inlineStructForm.development_fee) || 0,
      laboratory_fee: Number(inlineStructForm.laboratory_fee) || 0,
      library_fee: Number(inlineStructForm.library_fee) || 0,
      sports_activity_fee: Number(inlineStructForm.sports_activity_fee) || 0,
      previous_total: inlineStructForm.previous_total,
      apply_to_students: inlineStructForm.applyToStudents,
    });
  };

  const handleSaveStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!structForm.class_id) {
      showToast('Select class', 'error');
      return;
    }

    const matchedClass = classes.find((c) => c.id === structForm.class_id);
    const existingStruct = structures.find(
      (s) =>
        s.class_id === structForm.class_id ||
        (matchedClass && s.class_grade.toLowerCase() === matchedClass.class_grade.toLowerCase())
    );

    setPendingStructConfirm({
      source: 'modal',
      class_id: structForm.class_id,
      class_label: matchedClass ? matchedClass.class_label || `${matchedClass.class_grade}-${matchedClass.section}` : 'Selected Class',
      academic_year: structForm.academic_year.trim() || '2026-2027',
      tuition_fee: Number(structForm.tuition_fee) || 0,
      development_fee: Number(structForm.development_fee) || 0,
      laboratory_fee: Number(structForm.laboratory_fee) || 0,
      library_fee: Number(structForm.library_fee) || 0,
      sports_activity_fee: Number(structForm.sports_activity_fee) || 0,
      previous_total: existingStruct ? Number(existingStruct.total_annual_fee || 0) : null,
      apply_to_students: structForm.applyToStudents,
    });
  };

  const executeConfirmSaveStructure = async () => {
    if (!pendingStructConfirm) return;
    try {
      setIsSavingStruct(true);
      const res = await fetch('/api/institution/fees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_structure',
          class_id: pendingStructConfirm.class_id,
          academic_year: pendingStructConfirm.academic_year,
          tuition_fee: pendingStructConfirm.tuition_fee,
          development_fee: pendingStructConfirm.development_fee,
          laboratory_fee: pendingStructConfirm.laboratory_fee,
          library_fee: pendingStructConfirm.library_fee,
          sports_activity_fee: pendingStructConfirm.sports_activity_fee,
          apply_to_students: pendingStructConfirm.apply_to_students,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save structure');
      }

      showToast(
        pendingStructConfirm.apply_to_students && typeof data.syncedStudents === 'number'
          ? `Fee structure saved & synced to ${data.syncedStudents} student(s)`
          : 'Fee structure saved',
        'success'
      );
      if (pendingStructConfirm.source === 'modal') {
        setIsStructOpen(false);
      } else {
        setEditingStructId(null);
      }
      setPendingStructConfirm(null);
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
      {/* Floating Action Dock */}
      <FloatingActionDock>
        <button
          onClick={loadFees}
          className="p-2 rounded-full text-slate-600 hover:bg-slate-100 cursor-pointer"
          title="Refresh"
        >
          <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
        </button>
        <button
          onClick={() => setIsStructOpen(true)}
          className="px-3 py-1.5 rounded-full text-slate-700 hover:bg-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5 text-[#185adb]" />
          <span>Class Structure</span>
        </button>
        <button
          onClick={() => openPayModal()}
          className="px-3.5 py-1.5 rounded-full bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Record Payment</span>
        </button>
      </FloatingActionDock>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Collected</span>
          <div className="text-2xl font-semibold text-emerald-600 mt-1">
            ₹{summary.totalCollected.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Pending Due</span>
          <div className="text-2xl font-semibold text-rose-600 mt-1">
            ₹{summary.totalDue.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Cleared</span>
          <div className="text-2xl font-semibold text-slate-900 mt-1">{summary.paidCount}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">With Dues</span>
          <div className="text-2xl font-semibold text-amber-600 mt-1">{summary.dueCount}</div>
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
          <button
            onClick={() => setTab('installments')}
            className={cn(
              'px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer',
              tab === 'installments' ? 'bg-[#185adb] text-white' : 'text-slate-600 hover:bg-slate-50'
            )}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Installments &amp; Late Fees</span>
          </button>
          <button
            onClick={() => setTab('handover')}
            className={cn(
              'px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer',
              tab === 'handover' ? 'bg-[#185adb] text-white' : 'text-slate-600 hover:bg-slate-50'
            )}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Cash Handover</span>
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
                  const feeStatus = String(s.fee_status || 'unpaid').toLowerCase();
                  const isPaid = due <= 0 && feeStatus === 'paid';
                  const statusLabel = isPaid ? 'Paid' : feeStatus === 'partial' ? 'Partial' : due > 0 ? 'Due' : 'Unpaid';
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
                            isPaid ? 'bg-emerald-50 text-emerald-700' : due > 0 ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'
                          )}
                        >
                          {isPaid ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          <span>{statusLabel}</span>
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
        ) : tab === 'installments' ? (
          <FeeInstallmentsTab
            classes={classes}
            structures={structures}
            onFeesUpdated={loadFees}
          />
        ) : tab === 'handover' ? (
          <CashHandoverTab />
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
                <th className="py-3 px-4 text-right w-24">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {structures.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    No fee structures
                  </td>
                </tr>
              ) : (
                structures.map((fs) => {
                  const isEditing = editingStructId === fs.id;
                  const inlineTotal =
                    (Number(inlineStructForm.tuition_fee) || 0) +
                    (Number(inlineStructForm.development_fee) || 0) +
                    (Number(inlineStructForm.laboratory_fee) || 0) +
                    (Number(inlineStructForm.library_fee) || 0) +
                    (Number(inlineStructForm.sports_activity_fee) || 0);
                  const delta = inlineTotal - inlineStructForm.previous_total;

                  return (
                    <React.Fragment key={fs.id}>
                      <tr className={cn('hover:bg-slate-50/60 transition-colors', isEditing && 'bg-sky-50/40')}>
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {fs.class_label || `${fs.class_grade}${fs.section ? `-${fs.section}` : ''}`}
                        </td>
                        <td className="py-3 px-4 text-slate-500">{fs.academic_year}</td>
                        <td className="py-3 px-4 font-mono">₹{Number(fs.tuition_fee || 0).toLocaleString('en-IN')}</td>
                        <td className="py-3 px-4 font-mono">₹{Number(fs.development_fee || 0).toLocaleString('en-IN')}</td>
                        <td className="py-3 px-4 font-mono">₹{Number(fs.laboratory_fee || 0).toLocaleString('en-IN')}</td>
                        <td className="py-3 px-4 font-mono">₹{Number(fs.library_fee || 0).toLocaleString('en-IN')}</td>
                        <td className="py-3 px-4 font-mono">₹{Number(fs.sports_activity_fee || 0).toLocaleString('en-IN')}</td>
                        <td className="py-3 px-4 text-right font-semibold text-[#185adb]">
                          ₹{Number(fs.total_annual_fee || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openInlineStructEditor(fs)}
                            className={cn(
                              'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer',
                              isEditing
                                ? 'bg-[#185adb] text-white'
                                : 'bg-slate-100 hover:bg-sky-50 text-slate-700 hover:text-[#185adb]'
                            )}
                          >
                            <Pencil className="w-3 h-3" />
                            <span>{isEditing ? 'Close' : 'Edit'}</span>
                            <ChevronDown className={cn('w-3 h-3 transition-transform', isEditing && 'rotate-180')} />
                          </button>
                        </td>
                      </tr>

                      {isEditing && (
                        <tr className="bg-slate-50/90">
                          <td colSpan={9} className="p-4 border-t border-sky-100">
                            <form onSubmit={requestInlineStructConfirm} className="space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-200/80">
                                <div className="flex items-center gap-2.5">
                                  <span className="text-xs font-bold text-slate-900">
                                    {inlineStructForm.class_label} Fee Breakdown
                                  </span>
                                  <span className="text-[11px] font-medium text-slate-500">
                                    Previous: ₹{inlineStructForm.previous_total.toLocaleString('en-IN')}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-semibold text-slate-600">Session</span>
                                  <input
                                    type="text"
                                    required
                                    value={inlineStructForm.academic_year}
                                    onChange={(e) =>
                                      setInlineStructForm((prev) => ({ ...prev, academic_year: e.target.value }))
                                    }
                                    className="w-28 h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                                {[
                                  { key: 'tuition_fee', label: 'Tuition Fee' },
                                  { key: 'development_fee', label: 'Development' },
                                  { key: 'laboratory_fee', label: 'Laboratory' },
                                  { key: 'library_fee', label: 'Library' },
                                  { key: 'sports_activity_fee', label: 'Sports & Activity' },
                                ].map((field) => (
                                  <div key={field.key}>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                      {field.label}
                                    </label>
                                    <div className="relative">
                                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-xs">
                                        ₹
                                      </span>
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="0"
                                        value={(inlineStructForm as any)[field.key]}
                                        onChange={(e) =>
                                          setInlineStructForm((prev) => ({
                                            ...prev,
                                            [field.key]: sanitizeFeeInput(e.target.value),
                                          }))
                                        }
                                        className="w-full h-9 pl-6 pr-2.5 bg-white border border-slate-200 rounded-xl font-mono text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                <label className="flex items-center gap-2 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={inlineStructForm.applyToStudents}
                                    onChange={(e) =>
                                      setInlineStructForm((prev) => ({ ...prev, applyToStudents: e.target.checked }))
                                    }
                                    className="rounded border-slate-300"
                                  />
                                  <span className="font-semibold text-slate-700">
                                    Apply updated annual fee to enrolled students
                                  </span>
                                </label>

                                <div className="flex items-center gap-3">
                                  <div className="text-right">
                                    <span className="text-[11px] text-slate-500 mr-1.5">New Annual Total:</span>
                                    <span className="text-sm font-bold text-[#185adb] font-mono">
                                      ₹{inlineTotal.toLocaleString('en-IN')}
                                    </span>
                                    {delta !== 0 && (
                                      <span
                                        className={cn(
                                          'ml-1.5 text-[11px] font-semibold font-mono',
                                          delta > 0 ? 'text-amber-600' : 'text-emerald-600'
                                        )}
                                      >
                                        ({delta > 0 ? '+' : ''}₹{delta.toLocaleString('en-IN')})
                                      </span>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setEditingStructId(null)}
                                    className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="submit"
                                    disabled={isSavingStruct}
                                    className="px-4 py-1.5 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold cursor-pointer disabled:opacity-60"
                                  >
                                    Review &amp; Save
                                  </button>
                                </div>
                              </div>
                            </form>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        )}
      </div>

      <OfficeFeePaymentModal
        open={isPayOpen}
        initialIdentifier={payInitialIdentifier}
        onClose={() => setIsPayOpen(false)}
        onPaymentRecorded={loadFees}
        onSuccess={(msg) => showToast(msg, 'success')}
        onError={(msg) => showToast(msg, 'error')}
      />

      {/* Fee Structure Modal */}
      {isStructOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[85] flex items-center justify-center p-4 sm:p-6 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setIsStructOpen(false)}
          >
            <div
              className="bg-white rounded-2xl w-full max-w-md border border-slate-200 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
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
        </ModalPortal>
      )}

      {/* Confirmation Prompt Before Finalizing Fee Structure Update */}
      {pendingStructConfirm && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 sm:p-6 bg-slate-950/55 backdrop-blur-sm"
            onClick={() => !isSavingStruct && setPendingStructConfirm(null)}
          >
            <div
              className="bg-white rounded-2xl w-full max-w-md border border-slate-200 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-600 shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Confirm Fee Structure Update</h3>
                  <p className="text-[11px] text-slate-500">
                    {pendingStructConfirm.class_label} • {pendingStructConfirm.academic_year}
                  </p>
                </div>
              </div>

              <div className="p-5 space-y-3 text-xs">
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2">
                  <div className="grid grid-cols-2 gap-y-1.5 text-slate-600">
                    <span>Tuition</span>
                    <span className="text-right font-mono font-semibold text-slate-900">
                      ₹{pendingStructConfirm.tuition_fee.toLocaleString('en-IN')}
                    </span>
                    <span>Development</span>
                    <span className="text-right font-mono font-semibold text-slate-900">
                      ₹{pendingStructConfirm.development_fee.toLocaleString('en-IN')}
                    </span>
                    <span>Laboratory</span>
                    <span className="text-right font-mono font-semibold text-slate-900">
                      ₹{pendingStructConfirm.laboratory_fee.toLocaleString('en-IN')}
                    </span>
                    <span>Library</span>
                    <span className="text-right font-mono font-semibold text-slate-900">
                      ₹{pendingStructConfirm.library_fee.toLocaleString('en-IN')}
                    </span>
                    <span>Sports &amp; Activity</span>
                    <span className="text-right font-mono font-semibold text-slate-900">
                      ₹{pendingStructConfirm.sports_activity_fee.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                    <span className="font-bold text-slate-800">Total Annual Fee</span>
                    <div className="text-right font-mono">
                      {pendingStructConfirm.previous_total !== null && (
                        <span className="text-slate-400 line-through mr-2">
                          ₹{pendingStructConfirm.previous_total.toLocaleString('en-IN')}
                        </span>
                      )}
                      <span className="text-sm font-bold text-[#185adb]">
                        ₹{(
                          pendingStructConfirm.tuition_fee +
                          pendingStructConfirm.development_fee +
                          pendingStructConfirm.laboratory_fee +
                          pendingStructConfirm.library_fee +
                          pendingStructConfirm.sports_activity_fee
                        ).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>

                <div
                  className={cn(
                    'rounded-xl px-3.5 py-2.5 border text-[11px] font-medium leading-relaxed',
                    pendingStructConfirm.apply_to_students
                      ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  )}
                >
                  {pendingStructConfirm.apply_to_students
                    ? 'Applying this change will recalculate annual fee dues for all enrolled students in this class.'
                    : 'Only the class fee structure will be updated; existing student dues will remain unchanged.'}
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isSavingStruct}
                    onClick={() => setPendingStructConfirm(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold cursor-pointer hover:bg-slate-50 disabled:opacity-50"
                  >
                    Go Back
                  </button>
                  <button
                    type="button"
                    disabled={isSavingStruct}
                    onClick={executeConfirmSaveStructure}
                    className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                  >
                    {isSavingStruct && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isSavingStruct ? 'Updating...' : 'Confirm & Save'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
