'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Wallet,
  Plus,
  Loader2,
  RefreshCw,
  X,
  CheckCircle2,
  Search,
  Send,
  Clock,
  IndianRupee,
  Users2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';
import ModalPortal from '@/components/ui/ModalPortal';
import { FloatingActionDock } from '@/components/institution/FloatingActionDock';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function getFinancialYearLabel(monthName: string, yearStr: string): string {
  const yearNum = Number(yearStr) || new Date().getFullYear();
  const monthIdx = MONTHS.indexOf(monthName);
  // Indian FY runs April (idx 3) -> March (idx 2)
  const fyStart = monthIdx >= 3 ? yearNum : yearNum - 1;
  const fyEndShort = String((fyStart + 1) % 100).padStart(2, '0');
  return `FY ${fyStart}–${fyEndShort}`;
}

function computeDefaultComponents(monthlySalary: number) {
  const gross = Math.max(0, Number(monthlySalary || 0));
  const basic = Math.round(gross * 0.6);
  const hra = Math.round(gross * 0.25);
  const special = Math.max(0, gross - basic - hra);
  const pf = Math.round(basic * 0.12);
  const tax = gross > 50000 ? Math.round(gross * 0.05) : 0;
  return { basic, hra, special, pf, tax };
}

const formatINR = (n: number) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;

export default function PayrollModule() {
  const { institution } = useInstitution();
  const { showToast } = useToast();
  const [payslips, setPayslips] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const now = new Date();
  const currentYear = now.getFullYear();
  const yearOptions = useMemo(
    () => [currentYear - 2, currentYear - 1, currentYear, currentYear + 1, currentYear + 2].map(String),
    [currentYear]
  );

  const [filterMonth, setFilterMonth] = useState(MONTHS[now.getMonth()]);
  const [filterYear, setFilterYear] = useState(String(currentYear));
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DISBURSED' | 'DUE'>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [form, setForm] = useState({
    staff_id: '',
    billing_month: MONTHS[now.getMonth()],
    billing_year: String(currentYear),
    basic_pay: 0,
    hra: 0,
    special_allowance: 0,
    pf_deduction: 0,
    tax_deduction: 0,
    other_deductions: 0,
    payment_status: 'DISBURSED' as 'DISBURSED' | 'PENDING',
    transaction_ref: '',
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const fetchPayroll = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/payroll', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) {
        setPayslips(data.payslips || []);
        setStaff(data.staff || []);
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchPayrollRef = React.useRef(fetchPayroll);
  fetchPayrollRef.current = fetchPayroll;

  useEffect(() => {
    fetchPayrollRef.current();
  }, [institution?.id]);

  const openPayModalForStaff = (staffMember?: any) => {
    const target = staffMember || staff[0];
    if (!target) {
      showToast('No active staff available for payroll.', 'info');
      return;
    }
    const comp = computeDefaultComponents(Number(target.monthly_salary || 0));
    setForm({
      staff_id: target.id,
      billing_month: filterMonth,
      billing_year: filterYear,
      basic_pay: comp.basic,
      hra: comp.hra,
      special_allowance: comp.special,
      pf_deduction: comp.pf,
      tax_deduction: comp.tax,
      other_deductions: 0,
      payment_status: 'DISBURSED',
      transaction_ref: '',
    });
    setIsModalOpen(true);
  };

  const handleStaffSelect = (staffId: string) => {
    const st = staff.find((s) => s.id === staffId);
    const comp = computeDefaultComponents(Number(st?.monthly_salary || 0));
    setForm((prev) => ({
      ...prev,
      staff_id: staffId,
      basic_pay: comp.basic,
      hra: comp.hra,
      special_allowance: comp.special,
      pf_deduction: comp.pf,
      tax_deduction: comp.tax,
      other_deductions: 0,
    }));
  };

  const handleGenerateSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const res = await fetch('/api/institution/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate_single', ...form }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to disburse payslip', 'error');
        return;
      }
      showToast(
        form.payment_status === 'DISBURSED' ? 'Salary disbursed and slip issued.' : 'Payslip saved as pending.',
        'success'
      );
      setIsModalOpen(false);
      fetchPayroll();
    } catch (err: any) {
      showToast(err?.message || 'Failed to generate payslip', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkDisbursed = async (slipId: string) => {
    try {
      setBusyId(slipId);
      const res = await fetch('/api/institution/payroll', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: slipId, payment_status: 'DISBURSED' }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to mark disbursed');
      }
      showToast('Salary marked disbursed.', 'success');
      fetchPayroll();
    } catch (err: any) {
      showToast(err?.message || 'Update failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const cycleSlipsByStaff = useMemo(() => {
    const map = new Map<string, any>();
    for (const p of payslips) {
      if (
        String(p.billing_month || '').toLowerCase() === filterMonth.toLowerCase() &&
        String(p.billing_year || '') === filterYear
      ) {
        if (!map.has(p.staff_id)) {
          map.set(p.staff_id, p);
        }
      }
    }
    return map;
  }, [payslips, filterMonth, filterYear]);

  const staffRows = useMemo(() => {
    return staff.map((s) => {
      const slip = cycleSlipsByStaff.get(s.id) || null;
      const monthly = Number(s.monthly_salary || 0);
      const fallback = computeDefaultComponents(monthly);

      const basic = slip ? Number(slip.basic_pay || 0) : fallback.basic;
      const hra = slip ? Number(slip.hra || 0) : fallback.hra;
      const special = slip ? Number(slip.special_allowance || 0) : fallback.special;
      const deductions = slip
        ? Number(slip.pf_deduction || 0) +
          Number(slip.tax_deduction || 0) +
          Number(slip.other_deductions || 0)
        : 0;
      const net = slip ? Number(slip.net_salary || 0) : monthly;
      const status: 'DISBURSED' | 'PENDING' | 'UNPAID' = slip
        ? String(slip.payment_status || 'PENDING').toUpperCase() === 'DISBURSED'
          ? 'DISBURSED'
          : 'PENDING'
        : 'UNPAID';

      return {
        staff: s,
        slip,
        basic,
        hra,
        special,
        deductions,
        net,
        status,
      };
    });
  }, [staff, cycleSlipsByStaff]);

  const filteredRows = useMemo(() => {
    return staffRows.filter((row) => {
      if (statusFilter === 'DISBURSED' && row.status !== 'DISBURSED') return false;
      if (statusFilter === 'DUE' && row.status === 'DISBURSED') return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        String(row.staff.full_name || '').toLowerCase().includes(q) ||
        String(row.staff.staff_code || '').toLowerCase().includes(q) ||
        String(row.staff.designation || '').toLowerCase().includes(q) ||
        String(row.staff.department || '').toLowerCase().includes(q)
      );
    });
  }, [staffRows, statusFilter, searchQuery]);

  const totals = useMemo(() => {
    let obligation = 0;
    let disbursed = 0;
    let paidCount = 0;
    for (const r of staffRows) {
      obligation += r.net;
      if (r.status === 'DISBURSED') {
        disbursed += r.net;
        paidCount += 1;
      }
    }
    return {
      obligation,
      disbursed,
      pending: Math.max(0, obligation - disbursed),
      paidCount,
      dueCount: staffRows.length - paidCount,
    };
  }, [staffRows]);

  const netPreview = Math.max(
    0,
    Number(form.basic_pay || 0) +
      Number(form.hra || 0) +
      Number(form.special_allowance || 0) -
      Number(form.pf_deduction || 0) -
      Number(form.tax_deduction || 0) -
      Number(form.other_deductions || 0)
  );

  return (
    <div className="space-y-5">
      {/* Floating Action Dock */}
      <FloatingActionDock>
        <button
          onClick={fetchPayroll}
          className="p-2 rounded-full text-slate-600 hover:bg-slate-100 cursor-pointer"
          title="Refresh Payroll"
        >
          <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
        </button>
        <button
          onClick={() => openPayModalForStaff()}
          disabled={staff.length === 0}
          className="px-3.5 py-1.5 rounded-full bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Payslip</span>
        </button>
      </FloatingActionDock>

      {/* 1. Compact Payroll Summary KPI Strip (4 Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 border-t-2 border-t-sky-500 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
              Cycle Obligation
            </span>
            <div className="w-6 h-6 rounded-md bg-sky-50 text-sky-600 flex items-center justify-center">
              <IndianRupee className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-xl font-bold text-slate-900 tabular-nums block">
              {formatINR(totals.obligation)}
            </span>
            <span className="text-[10.5px] text-slate-500 block mt-0.5">
              {filterMonth} {filterYear} · {getFinancialYearLabel(filterMonth, filterYear)}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 border-t-2 border-t-emerald-500 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
              Disbursed
            </span>
            <div className="w-6 h-6 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-xl font-bold text-emerald-700 tabular-nums block">
              {formatINR(totals.disbursed)}
            </span>
            <span className="text-[10.5px] text-slate-500 block mt-0.5">
              {totals.paidCount} of {staffRows.length} paid
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 border-t-2 border-t-amber-500 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
              Pending Pay
            </span>
            <div className="w-6 h-6 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-xl font-bold text-amber-700 tabular-nums block">
              {formatINR(totals.pending)}
            </span>
            <span className="text-[10.5px] text-slate-500 block mt-0.5">
              {totals.dueCount} remaining staff
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 border-t-2 border-t-indigo-500 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
              Active Staff
            </span>
            <div className="w-6 h-6 rounded-md bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Users2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-xl font-bold text-slate-900 tabular-nums block">
              {staffRows.length}
            </span>
            <span className="text-[10.5px] text-slate-500 block mt-0.5">
              On active payroll roster
            </span>
          </div>
        </div>
      </div>

      {/* 2. Cycle Selector & Filter Bar */}
      <div className="bg-white rounded-xl p-2.5 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            aria-label="Payroll Month"
            className="h-8 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#185adb] cursor-pointer"
          >
            {MONTHS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            aria-label="Payroll Year"
            className="h-8 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-semibold text-slate-800 focus:outline-none focus:border-[#185adb] cursor-pointer"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <span className="h-8 inline-flex items-center px-2.5 rounded-lg bg-sky-50 border border-sky-100 text-[#185adb] text-[11px] font-mono font-semibold">
            {getFinancialYearLabel(filterMonth, filterYear)}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap flex-1 justify-end">
          <div className="relative min-w-[180px] max-w-xs flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search staff, code, dept..."
              className="w-full h-8 pl-8 pr-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-[#185adb]"
            />
          </div>

          <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg text-[11px] font-medium text-slate-600">
            {[
              { id: 'ALL', label: `All (${staffRows.length})` },
              { id: 'DISBURSED', label: `Paid (${totals.paidCount})` },
              { id: 'DUE', label: `Due (${totals.dueCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id as any)}
                className={cn(
                  'px-2.5 py-1 rounded-md transition-colors cursor-pointer',
                  statusFilter === tab.id
                    ? 'bg-white text-[#185adb] font-semibold shadow-2xs'
                    : 'hover:text-slate-900'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3. 4 x N Staff Payroll Distribution Matrix */}
      {loading && staff.length === 0 ? (
        <div className="py-16 text-center text-xs text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#185adb]" />
          Loading staff payroll...
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200/80 py-14 text-center space-y-2">
          <Wallet className="w-7 h-7 text-slate-300 mx-auto" />
          <div className="text-xs font-semibold text-slate-600">
            No matching staff found for {filterMonth} {filterYear}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {filteredRows.map(({ staff: s, slip, basic, hra, special, deductions, net, status }) => {
            const isPaid = status === 'DISBURSED';
            const isPending = status === 'PENDING';

            return (
              <div
                key={s.id}
                className={cn(
                  'bg-white rounded-xl border shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 flex flex-col justify-between gap-3 transition-colors',
                  isPaid
                    ? 'border-emerald-200/80'
                    : isPending
                    ? 'border-amber-200/80'
                    : 'border-slate-200/80 hover:border-slate-300'
                )}
              >
                {/* Staff Header & Status */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-xs font-bold text-slate-900 truncate" title={s.full_name}>
                      {s.full_name}
                    </h3>
                    <div className="text-[10.5px] text-slate-500 truncate mt-0.5">
                      <span className="font-mono text-[#185adb] font-medium">{s.staff_code}</span>
                      {' · '}
                      <span>{s.designation || s.department || 'Staff'}</span>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0',
                      isPaid
                        ? 'bg-emerald-50 text-emerald-700'
                        : isPending
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                    )}
                  >
                    {isPaid ? 'Paid' : isPending ? 'Pending' : 'Due'}
                  </span>
                </div>

                {/* Net Salary Figure */}
                <div className="flex items-baseline justify-between border-y border-slate-100 py-2">
                  <span className="text-[10.5px] font-medium text-slate-400 uppercase tracking-wider">
                    {slip ? 'Net Pay' : 'Monthly'}
                  </span>
                  <span className="text-lg font-bold text-slate-900 font-mono tabular-nums">
                    {formatINR(net)}
                  </span>
                </div>

                {/* Small Standard Pay Distribution Grid */}
                <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                  <div className="px-2 py-1 rounded-md bg-slate-50/90 flex items-center justify-between">
                    <span className="text-slate-500">Basic</span>
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {formatINR(basic)}
                    </span>
                  </div>
                  <div className="px-2 py-1 rounded-md bg-slate-50/90 flex items-center justify-between">
                    <span className="text-slate-500">HRA</span>
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {formatINR(hra)}
                    </span>
                  </div>
                  <div className="px-2 py-1 rounded-md bg-slate-50/90 flex items-center justify-between">
                    <span className="text-slate-500">Allow.</span>
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {formatINR(special)}
                    </span>
                  </div>
                  <div className="px-2 py-1 rounded-md bg-slate-50/90 flex items-center justify-between">
                    <span className="text-slate-500">Deduct.</span>
                    <span className="font-mono font-semibold text-rose-600 tabular-nums">
                      {deductions > 0 ? `-${formatINR(deductions)}` : '₹0'}
                    </span>
                  </div>
                </div>

                {/* Pay / Disbursed Footer Action */}
                <div className="pt-0.5">
                  {isPaid ? (
                    <div className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-50/80 border border-emerald-200/70 flex items-center justify-between text-[10.5px] text-emerald-700 font-medium">
                      <span className="flex items-center gap-1 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Disbursed
                      </span>
                      <span className="font-mono text-[10px] text-emerald-600 truncate max-w-[95px]">
                        {slip?.transaction_ref || 'Settled'}
                      </span>
                    </div>
                  ) : isPending && slip ? (
                    <button
                      type="button"
                      disabled={busyId === slip.id}
                      onClick={() => handleMarkDisbursed(slip.id)}
                      className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      {busyId === slip.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Mark Paid</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openPayModalForStaff(s)}
                      className="w-full py-1.5 px-3 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Pay {formatINR(net)}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Sleek Divider + Staff Payment Log */}
      <div className="border-t border-slate-200/80 pt-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Payment Log
          </h3>
          <span className="text-[11px] font-mono text-slate-400">
            {payslips.length} {payslips.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          {payslips.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No salary disbursements recorded yet.
            </div>
          ) : (
            <table className="w-full text-left text-[11.5px] border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-3.5">Staff</th>
                  <th className="py-2.5 px-3.5">Cycle</th>
                  <th className="py-2.5 px-3.5">Ref #</th>
                  <th className="py-2.5 px-3.5">Paid On</th>
                  <th className="py-2.5 px-3.5 text-right">Net Paid</th>
                  <th className="py-2.5 px-3.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payslips.slice(0, 20).map((p) => {
                  const isPaid = String(p.payment_status || '').toUpperCase() === 'DISBURSED';
                  const paidDateRaw = p.disbursed_at || p.created_at;
                  const paidDate = paidDateRaw
                    ? new Date(paidDateRaw).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })
                    : '—';
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-3.5">
                        <span className="font-semibold text-slate-900">{p.staff_name}</span>
                        <span className="ml-2 text-[10.5px] font-mono text-slate-400">
                          {p.staff_code}
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-600">
                        {p.billing_month} {p.billing_year}
                      </td>
                      <td className="py-2.5 px-3.5 font-mono text-[11px] text-slate-500">
                        {p.transaction_ref || '—'}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-500 tabular-nums">{paidDate}</td>
                      <td className="py-2.5 px-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatINR(Number(p.net_salary || 0))}
                      </td>
                      <td className="py-2.5 px-3.5 text-right">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold',
                            isPaid
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                          )}
                        >
                          {isPaid ? 'Disbursed' : 'Pending'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Disburse / Generate Single Payslip Modal */}
      {isModalOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[85] flex items-center justify-center p-4 sm:p-6 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setIsModalOpen(false)}
          >
            <div
              className="bg-white rounded-2xl w-full max-w-lg border border-slate-200 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
                <h3 className="text-sm font-bold text-slate-900">Disburse Staff Salary</h3>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleGenerateSingle} className="flex flex-col flex-1 min-h-0 text-xs">
                <div className="p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">Staff Member *</label>
                      <select
                        required
                        value={form.staff_id}
                        onChange={(e) => handleStaffSelect(e.target.value)}
                        className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg font-medium focus:outline-none focus:border-[#185adb]"
                      >
                        {staff.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.full_name} ({s.staff_code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Month</label>
                      <select
                        value={form.billing_month}
                        onChange={(e) => setForm({ ...form, billing_month: e.target.value })}
                        className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb]"
                      >
                        {MONTHS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Year</label>
                      <select
                        value={form.billing_year}
                        onChange={(e) => setForm({ ...form, billing_year: e.target.value })}
                        className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#185adb]"
                      >
                        {yearOptions.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-2.5">
                    <span className="block text-[10.5px] font-bold uppercase tracking-wider text-emerald-700">
                      Earnings
                    </span>
                    <div className="grid grid-cols-3 gap-2.5">
                      {[
                        { k: 'basic_pay', l: 'Basic Pay' },
                        { k: 'hra', l: 'HRA' },
                        { k: 'special_allowance', l: 'Allowances' },
                      ].map((f) => (
                        <div key={f.k}>
                          <label className="block font-semibold text-slate-700 mb-1">{f.l}</label>
                          <input
                            type="number"
                            min={0}
                            value={(form as any)[f.k]}
                            onChange={(e) => setForm({ ...form, [f.k]: Number(e.target.value) })}
                            className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#185adb]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-2.5">
                    <span className="block text-[10.5px] font-bold uppercase tracking-wider text-rose-700">
                      Deductions
                    </span>
                    <div className="grid grid-cols-3 gap-2.5">
                      {[
                        { k: 'pf_deduction', l: 'PF' },
                        { k: 'tax_deduction', l: 'Tax' },
                        { k: 'other_deductions', l: 'Other' },
                      ].map((f) => (
                        <div key={f.k}>
                          <label className="block font-semibold text-slate-700 mb-1">{f.l}</label>
                          <input
                            type="number"
                            min={0}
                            value={(form as any)[f.k]}
                            onChange={(e) => setForm({ ...form, [f.k]: Number(e.target.value) })}
                            className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#185adb]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Disbursement Status</label>
                      <select
                        value={form.payment_status}
                        onChange={(e) =>
                          setForm({ ...form, payment_status: e.target.value as 'DISBURSED' | 'PENDING' })
                        }
                        className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg font-semibold focus:outline-none focus:border-[#185adb]"
                      >
                        <option value="DISBURSED">Disbursed (Paid)</option>
                        <option value="PENDING">Pending Approval</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Transaction Reference</label>
                      <input
                        type="text"
                        value={form.transaction_ref}
                        onChange={(e) => setForm({ ...form, transaction_ref: e.target.value })}
                        placeholder="Auto-generated if blank"
                        className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#185adb]"
                      />
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
                  <div>
                    <span className="text-[10.5px] font-semibold text-slate-500 block">Net Pay</span>
                    <span className="text-base font-bold text-emerald-700 font-mono">
                      {formatINR(netPreview)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {submitting
                        ? 'Processing...'
                        : form.payment_status === 'DISBURSED'
                        ? 'Disburse Salary'
                        : 'Save Pending Slip'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
