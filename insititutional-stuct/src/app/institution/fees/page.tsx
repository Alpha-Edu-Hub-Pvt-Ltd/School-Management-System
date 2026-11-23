'use client';

import React, { useState, useEffect } from 'react';
import {
  CreditCard, Plus, CheckCircle2, Download,
  Receipt, Clock, User, Check, X, Loader2
} from 'lucide-react';
import { ModulePageSkeleton } from '@/components/institution/ModulePageSkeleton';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

interface FeeInvoiceItem {
  id: string;
  invoice_number: string;
  student_name: string;
  roll_number: string;
  class_name: string;
  category: string;
  total_amount: number;
  paid_amount: number;
  payment_mode: string;
  status: string;
  issued_date: string;
  receipt_id: string;
}

export default function FeesModule() {
  const [invoices, setInvoices] = useState<FeeInvoiceItem[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const [newInvoice, setNewInvoice] = useState({
    student_id: '',
    category: 'Tuition & Academic Term Fee',
    total_amount: 15000,
    payment_mode: 'Direct Bank Transfer',
  });

  const { institution } = useInstitution();
  const cacheKey = `fees_${institution?.id || 'default'}`;

  const fetchFeesData = async (force = false) => {
    try {
      if (!force && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<{ invoices: FeeInvoiceItem[]; students: any[] }>(cacheKey);
        if (cached) {
          setInvoices(cached.invoices);
          setStudents(cached.students);
          if (cached.students.length > 0 && !newInvoice.student_id) {
            setNewInvoice((prev) => ({ ...prev, student_id: cached.students[0].id }));
          }
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      const res = await fetch('/api/institution/students');
      const data = await res.json();
      if (data.success && data.students) {
        setStudents(data.students);
        if (data.students.length > 0 && !newInvoice.student_id) {
          setNewInvoice((prev) => ({ ...prev, student_id: data.students[0].id }));
        }

        const invList: FeeInvoiceItem[] = data.students.map((s: any, idx: number) => ({
          id: `inv-${s.id}`,
          invoice_number: `INV-2026-${String(idx + 89).padStart(3, '0')}`,
          student_name: s.full_name,
          roll_number: s.roll_number || '14',
          class_name: `${s.class_grade || 'Class 10'} ${s.section || 'A'}`,
          category: 'Tuition & Academic Term Fee',
          total_amount: 15000,
          paid_amount: s.fee_status === 'paid' ? 15000 : 0,
          payment_mode: 'Direct Bank Transfer',
          status: s.fee_status || 'paid',
          issued_date: '01 Nov 2026',
          receipt_id: `RCP-2026-${String(idx + 89).padStart(3, '0')}`,
        }));
        setInvoices(invList);
        setClientNavCache(cacheKey, { invoices: invList, students: data.students });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (hasClientNavCache(cacheKey)) {
      const cached = getClientNavCache<{ invoices: FeeInvoiceItem[]; students: any[] }>(cacheKey);
      if (cached) {
        setInvoices(cached.invoices);
        setStudents(cached.students);
        if (cached.students.length > 0 && !newInvoice.student_id) {
          setNewInvoice((prev) => ({ ...prev, student_id: cached.students[0].id }));
        }
        setLoading(false);
        return;
      }
    }
    fetchFeesData();
  }, [institution?.id]);

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const targetStudent = students.find((s) => s.id === newInvoice.student_id) || students[0];
    const newInv: FeeInvoiceItem = {
      id: `inv-${Date.now()}`,
      invoice_number: `INV-2026-${String(invoices.length + 90).padStart(3, '0')}`,
      student_name: targetStudent?.full_name || 'Student',
      roll_number: targetStudent?.roll_number || '1',
      class_name: `${targetStudent?.class_grade || 'Class 10'} ${targetStudent?.section || 'A'}`,
      category: newInvoice.category,
      total_amount: Number(newInvoice.total_amount),
      paid_amount: Number(newInvoice.total_amount),
      payment_mode: newInvoice.payment_mode,
      status: 'paid',
      issued_date: 'Today',
      receipt_id: `RCP-2026-${String(invoices.length + 90).padStart(3, '0')}`,
    };
    setInvoices((prev) => [newInv, ...prev]);
    setIsAddModalOpen(false);
  };

  const totalCollected = invoices.reduce((sum, inv) => sum + inv.paid_amount, 0);
  const totalDues = invoices.reduce((sum, inv) => sum + (inv.total_amount - inv.paid_amount), 0);

  return (
    <>
      <ModulePageSkeleton
        title="Fees & Invoicing Management"
        subtitle="Fee structure setup, online gateway collections, monthly invoices, receipts, and overdue tracking"
        primaryActionLabel="Issue Fee Invoice"
        onPrimaryAction={() => setIsAddModalOpen(true)}
        searchPlaceholder="Search fee receipts by student name, invoice ID, or roll number..."
        filterOptions={['All Invoices', 'Paid Receipts', 'Pending Due']}
        stats={[
          { label: 'Fee Collected', value: `₹${totalCollected.toLocaleString('en-IN')}`, subtext: 'Settled dues' },
          { label: 'Pending Dues', value: `₹${totalDues.toLocaleString('en-IN')}`, subtext: totalDues === 0 ? 'Zero overdue balances' : 'Outstanding dues' },
          { label: 'Settlement Ratio', value: invoices.length > 0 ? `${Math.round((totalCollected / (totalCollected + totalDues || 1)) * 100)}%` : '100%', subtext: 'Bank & UPI transfers' },
          { label: 'Active Payers', value: invoices.length.toString(), subtext: 'Enrolled students' },
        ]}
        columns={[
          { header: 'Invoice # & Date', accessor: 'invoice' },
          { header: 'Student Name & Class', accessor: 'student' },
          { header: 'Fee Category', accessor: 'category' },
          { header: 'Total Payable', accessor: 'amount' },
          { header: 'Paid Amount', accessor: 'paid' },
          { header: 'Payment Mode', accessor: 'mode' },
          { header: 'Status', accessor: 'status' },
        ]}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/60 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Invoice # & Date</th>
                <th className="py-3 px-4">Student & Roll</th>
                <th className="py-3 px-4">Class</th>
                <th className="py-3 px-4">Fee Category</th>
                <th className="py-3 px-4">Total Amount</th>
                <th className="py-3 px-4">Payment Mode</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto text-indigo-600 mb-2" />
                    <span>Loading fee ledger from database...</span>
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No fee invoices generated yet. Click &quot;Issue Fee Invoice&quot; to begin.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-semibold text-slate-800">
                      <div>
                        <p>{inv.invoice_number}</p>
                        <p className="text-[10px] text-slate-400 font-normal">{inv.issued_date}</p>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-800">{inv.student_name}</p>
                      <p className="text-[11px] text-slate-400">Roll #{inv.roll_number}</p>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 font-medium">
                      {inv.class_name}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      {inv.category}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      ₹{inv.total_amount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">
                      {inv.payment_mode}
                    </td>
                    <td className="py-3.5 px-4">
                      {inv.status === 'paid' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Paid & Settled
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          Payment Pending
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-600 font-mono text-[11px] font-semibold">
                        {inv.receipt_id}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </ModulePageSkeleton>

      {/* Issue Fee Invoice Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Issue Fee Invoice</h3>
                  <p className="text-xs text-slate-400">Institutional Billing Desk</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateInvoice} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Select Student</label>
                {students.length > 0 ? (
                  <select
                    value={newInvoice.student_id}
                    onChange={(e) => setNewInvoice({ ...newInvoice, student_id: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.class_grade || 'Class 10'} {s.section || 'A'})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="text-slate-400 py-2">No students enrolled yet.</div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Fee Category / Description</label>
                <input
                  type="text"
                  required
                  value={newInvoice.category}
                  onChange={(e) => setNewInvoice({ ...newInvoice, category: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    required
                    value={newInvoice.total_amount}
                    onChange={(e) => setNewInvoice({ ...newInvoice, total_amount: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Mode</label>
                  <select
                    value={newInvoice.payment_mode}
                    onChange={(e) => setNewInvoice({ ...newInvoice, payment_mode: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="Direct Bank Transfer">Direct Bank Transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="Debit Card">Debit Card</option>
                    <option value="Cash">Cash Receipt</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={students.length === 0}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors font-semibold shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Generate Invoice</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
