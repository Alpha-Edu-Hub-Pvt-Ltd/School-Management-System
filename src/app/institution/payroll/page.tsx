'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Wallet, Plus, Loader2, RefreshCw, X, CheckCircle2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';
import ModalPortal from '@/components/ui/ModalPortal';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export default function PayrollModule() {
  const { institution } = useInstitution();
  const { showToast } = useToast();
  const [payslips, setPayslips] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const now = new Date();
  const [filterMonth, setFilterMonth] = useState(MONTHS[now.getMonth()]);
  const [filterYear, setFilterYear] = useState(String(now.getFullYear()));
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [form, setForm] = useState({
    staff_id: '',
    billing_month: MONTHS[now.getMonth()],
    billing_year: String(now.getFullYear()),
    basic_pay: 0,
    hra: 0,
    special_allowance: 0,
    pf_deduction: 0,
    tax_deduction: 0,
    other_deductions: 0,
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
      const res = await fetch('/api/institution/payroll');
      const data = await res.json();
      if (data.success) {
        setPayslips(data.payslips || []);
        setStaff(data.staff || []);
        if ((data.staff || []).length > 0 && !form.staff_id) {
          const st = data.staff[0];
          const m = Number(st.monthly_salary || 0);
          setForm((prev) => ({
            ...prev,
            staff_id: st.id,
            basic_pay: Math.round(m * 0.6),
            hra: Math.round(m * 0.25),
            special_allowance: Math.max(0, m - Math.round(m * 0.6) - Math.round(m * 0.25)),
            pf_deduction: Math.round(m * 0.6 * 0.12),
          }));
        }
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

  const handleStaffSelect = (staffId: string) => {
    const st = staff.find((s) => s.id === staffId);
    const m = Number(st?.monthly_salary || 0);
    const b = Math.round(m * 0.6);
    const h = Math.round(m * 0.25);
    setForm((prev) => ({
      ...prev,
      staff_id: staffId,
      basic_pay: b,
      hra: h,
      special_allowance: Math.max(0, m - b - h),
      pf_deduction: Math.round(b * 0.12),
      tax_deduction: m > 50000 ? Math.round(m * 0.05) : 0,
    }));
  };

  const handleGenerateSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      const res = await fetch('/api/institution/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate_single', ...form }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to generate payslip', 'error');
        return;
      }
      showToast('Payslip generated', 'success');
      setIsModalOpen(false);
      fetchPayroll();
    } catch (err: any) {
      showToast(err?.message || 'Failed to generate payslip', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateBatch = async () => {
    try {
      setBusy(true);
      const res = await fetch('/api/institution/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate_batch',
          billing_month: filterMonth,
          billing_year: filterYear,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to generate batch payroll', 'error');
        return;
      }
      showToast(data.message || `Generated ${data.count || 0} payslip(s)`, 'success');
      fetchPayroll();
    } catch (err: any) {
      showToast(err?.message || 'Failed to generate batch payroll', 'error');
    } finally {
      setBusy(false);
    }
  };

  const filteredPayslips = useMemo(
    () =>
      payslips.filter(
        (p) =>
          (!filterMonth || String(p.billing_month).toLowerCase() === filterMonth.toLowerCase()) &&
          (!filterYear || String(p.billing_year) === filterYear)
      ),
    [payslips, filterMonth, filterYear]
  );

  const totalNet = filteredPayslips.reduce((sum, p) => sum + Number(p.net_salary || 0), 0);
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
    <div className="space-y-5 max-w-6xl mx-auto pb-12">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-3 flex-wrap pb-2 border-b border-slate-200/70">
        <div className="flex items-center gap-2">
          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#185adb]"
          >
            {MONTHS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <input
            type="text"
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="h-9 w-20 px-3 bg-white border border-slate-200 rounded-xl text-xs font-mono text-center focus:outline-none focus:border-[#185adb]"
          />
          <span className="h-9 inline-flex items-center px-3 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-semibold tabular-nums">
            ₹{totalNet.toLocaleString('en-IN')} Net
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchPayroll}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
          </button>
          <button
            disabled={busy || staff.length === 0}
            onClick={handleGenerateBatch}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            Generate All
          </button>
          <button
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Payslip</span>
          </button>
        </div>
      </div>

      {/* Payslips Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        {loading && payslips.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#185adb]" />
            Loading...
          </div>
        ) : filteredPayslips.length === 0 ? (
          <div className="py-14 text-center space-y-2">
            <Wallet className="w-7 h-7 text-slate-300 mx-auto" />
            <div className="text-xs font-semibold text-slate-600">No Payslips ({filterMonth} {filterYear})</div>
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Faculty</th>
                <th className="px-4 py-3">Gross</th>
                <th className="px-4 py-3">Deductions</th>
                <th className="px-4 py-3">Net Salary</th>
                <th className="px-4 py-3">Ref #</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPayslips.map((p) => {
                const gross = Number(p.basic_pay || 0) + Number(p.hra || 0) + Number(p.special_allowance || 0);
                const ded = Number(p.pf_deduction || 0) + Number(p.tax_deduction || 0) + Number(p.other_deductions || 0);
                return (
                  <tr key={p.id} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{p.staff_name}</div>
                      <div className="text-[11px] font-mono text-slate-400">{p.staff_code} • {p.designation}</div>
                    </td>
                    <td className="px-4 py-3 font-mono">₹{gross.toLocaleString('en-IN')}</td>
                    <td className="px-4 py-3 font-mono text-rose-600">-₹{ded.toLocaleString('en-IN')}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-emerald-700">
                      ₹{Number(p.net_salary || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-500">{p.transaction_ref || '—'}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" /> {p.payment_status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Generate Single Payslip Modal */}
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
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Generate Payslip</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">Configure earnings and deductions for disbursement</p>
                </div>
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
                      <label className="block font-semibold text-slate-700 mb-1">Faculty *</label>
                      <select
                        required
                        value={form.staff_id}
                        onChange={(e) => handleStaffSelect(e.target.value)}
                        className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none focus:border-[#185adb]"
                      >
                        {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Month</label>
                      <select
                        value={form.billing_month}
                        onChange={(e) => setForm({ ...form, billing_month: e.target.value })}
                        className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                      >
                        {MONTHS.map((m) => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Year</label>
                      <input
                        type="text"
                        required
                        value={form.billing_year}
                        onChange={(e) => setForm({ ...form, billing_year: e.target.value })}
                        className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-none focus:border-[#185adb]"
                      />
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-2.5">
                    <span className="block text-[10.5px] font-bold uppercase tracking-wider text-emerald-700">Earnings</span>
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
                    <span className="block text-[10.5px] font-bold uppercase tracking-wider text-rose-700">Deductions</span>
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

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Transaction Reference</label>
                    <input
                      type="text"
                      value={form.transaction_ref}
                      onChange={(e) => setForm({ ...form, transaction_ref: e.target.value })}
                      placeholder="Auto-generated if left blank"
                      className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
                  <div>
                    <span className="text-[10.5px] font-semibold text-slate-500 block">Net Disbursed</span>
                    <span className="text-base font-bold text-emerald-700 font-mono">
                      ₹{netPreview.toLocaleString('en-IN')}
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
                      disabled={busy}
                      className="px-5 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {busy ? 'Saving...' : 'Disburse'}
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
