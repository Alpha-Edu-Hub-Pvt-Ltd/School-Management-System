'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Trash2, Loader2, Search, CheckCircle2 } from 'lucide-react';
import { useToast } from '@/context/ToastContext';

interface Expense {
  id: string;
  voucher_number: string;
  category: string;
  title: string;
  vendor_name: string | null;
  amount: number;
  payment_mode: string;
  expense_date: string;
  status: string;
  reference_no: string | null;
  notes: string | null;
  recorded_by_name: string | null;
}

const CATEGORIES = [
  'Utilities',
  'Maintenance',
  'Laboratory',
  'Library',
  'Transport',
  'Events',
  'IT & Software',
  'Supplies',
  'Other',
];

const formatINR = (val: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

export default function FinanceExpensesPage() {
  const { showToast } = useToast();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categoryTotals, setCategoryTotals] = useState<Array<{ category: string; count: number; total: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const [form, setForm] = useState({
    category: 'Utilities',
    title: '',
    vendor_name: '',
    amount: '',
    payment_mode: 'BANK_TRANSFER',
    expense_date: new Date().toISOString().slice(0, 10),
    reference_no: '',
    notes: '',
  });

  const loadExpenses = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/finance/expenses', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success) {
        setExpenses(data.expenses || []);
        setCategoryTotals(data.categoryTotals || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || Number(form.amount) <= 0) {
      showToast('Enter voucher title and valid amount.', 'error');
      return;
    }
    try {
      setSaving(true);
      const res = await fetch('/api/institution/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          amount: Number(form.amount),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to record voucher');
      showToast(`Voucher ${data.expense.voucher_number} saved.`, 'success');
      setForm({
        category: 'Utilities',
        title: '',
        vendor_name: '',
        amount: '',
        payment_mode: 'BANK_TRANSFER',
        expense_date: new Date().toISOString().slice(0, 10),
        reference_no: '',
        notes: '',
      });
      loadExpenses();
    } catch (err: any) {
      showToast(err.message || 'Unable to save expense', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    const res = await fetch('/api/institution/finance/expenses', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      showToast(`Status updated to ${status}.`, 'success');
      loadExpenses();
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/institution/finance/expenses?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      showToast('Voucher removed.', 'info');
      loadExpenses();
    }
  };

  const filtered = expenses.filter((e) => {
    if (categoryFilter !== 'ALL' && e.category !== categoryFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      e.title.toLowerCase().includes(q) ||
      e.voucher_number.toLowerCase().includes(q) ||
      (e.vendor_name || '').toLowerCase().includes(q)
    );
  });

  const totalShown = filtered.reduce((acc, item) => acc + item.amount, 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left 4 cols: Compact Voucher Entry Form */}
      <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 sticky top-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Record Expense Voucher</h2>
          <span className="text-[11px] font-mono text-[#0f766e] bg-teal-50 px-2 py-0.5 rounded-md font-semibold">
            Ledger
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Title *</label>
            <input
              type="text"
              required
              placeholder="Electricity Bill — Dec"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f766e]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f766e]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Amount (INR) *</label>
              <input
                type="number"
                required
                min={1}
                step="any"
                placeholder="4500"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f766e]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Payment Mode</label>
              <select
                value={form.payment_mode}
                onChange={(e) => setForm({ ...form, payment_mode: e.target.value })}
                className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f766e]"
              >
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="CHEQUE">Cheque</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={form.expense_date}
                onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
                className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f766e]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Vendor / Payee</label>
              <input
                type="text"
                placeholder="Vendor name"
                value={form.vendor_name}
                onChange={(e) => setForm({ ...form, vendor_name: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f766e]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Ref / Bill No.</label>
              <input
                type="text"
                placeholder="INV-204"
                value={form.reference_no}
                onChange={(e) => setForm({ ...form, reference_no: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f766e]"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Notes</label>
            <textarea
              rows={2}
              placeholder="Optional remarks"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f766e]"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-lg bg-[#0f766e] hover:bg-[#115e59] text-white font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            <span>Save Voucher</span>
          </button>
        </form>
      </div>

      {/* Right 8 cols: Category Totals + Voucher Table */}
      <div className="lg:col-span-8 space-y-4">
        {categoryTotals.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCategoryFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                categoryFilter === 'ALL'
                  ? 'bg-[#0f766e] text-white border-[#0f766e]'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              All ({expenses.length})
            </button>
            {categoryTotals.map((c) => (
              <button
                key={c.category}
                type="button"
                onClick={() => setCategoryFilter(c.category)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  categoryFilter === c.category
                    ? 'bg-[#0f766e] text-white border-[#0f766e]'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                {c.category} · {formatINR(c.total)}
              </button>
            ))}
          </div>
        )}

        <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search voucher, payee..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f766e]"
              />
            </div>
            <div className="text-xs font-semibold text-slate-700 tabular-nums">
              Total: <span className="text-[#0f766e]">{formatINR(totalShown)}</span>
            </div>
          </div>

          {loading ? (
            <div className="py-12 flex items-center justify-center text-xs text-slate-400 gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#0f766e]" />
              <span>Loading vouchers...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">No vouchers found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50/80 text-slate-500 text-left border-b border-slate-100">
                    <th className="py-2.5 px-4 font-semibold">Voucher</th>
                    <th className="py-2.5 px-4 font-semibold">Particulars</th>
                    <th className="py-2.5 px-4 font-semibold">Date</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-4 font-mono text-[11px] font-semibold text-slate-700">
                        {item.voucher_number}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">{item.title}</div>
                        <div className="text-[11px] text-slate-400">
                          {item.category}
                          {item.vendor_name ? ` · ${item.vendor_name}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 tabular-nums">{item.expense_date}</td>
                      <td className="py-2.5 px-4">
                        <select
                          value={item.status}
                          onChange={(e) => handleStatusChange(item.id, e.target.value)}
                          className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          <option value="PENDING">PENDING</option>
                          <option value="APPROVED">APPROVED</option>
                          <option value="PAID">PAID</option>
                          <option value="REJECTED">REJECTED</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-4 text-right font-bold text-slate-900 tabular-nums">
                        {formatINR(item.amount)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Delete voucher"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
