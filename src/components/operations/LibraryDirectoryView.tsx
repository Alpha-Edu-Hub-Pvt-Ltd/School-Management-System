'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Download,
  IndianRupee,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';

export type LibrarySection = 'catalog' | 'circulation' | 'audits';

export function LibraryDirectoryView({ section }: { section: LibrarySection }) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const [books, setBooks] = useState<any[]>([]);
  const [circulation, setCirculation] = useState<any[]>([]);
  const [audits, setAudits] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    totalTitles: 0,
    totalCopies: 0,
    availableCopies: 0,
    activeLoans: 0,
    overdueCount: 0,
    unpaidFines: 0,
    stockValue: 0,
  });

  const [search, setSearch] = useState('');
  const [clearanceQuery, setClearanceQuery] = useState('');

  // Modals
  const [isAddBookOpen, setIsAddBookOpen] = useState(false);
  const [isIssueOpen, setIsIssueOpen] = useState(false);
  const [returnTarget, setReturnTarget] = useState<any | null>(null);
  const [isAuditOpen, setIsAuditOpen] = useState(false);

  const [bookForm, setBookForm] = useState({
    accession_no: '',
    isbn: '',
    barcode: '',
    title: '',
    author: '',
    subject: '',
    category: 'General',
    rack_location: '',
    total_copies: '1',
    unit_price: '',
    vendor_name: '',
    invoice_number: '',
  });

  const [issueForm, setIssueForm] = useState({
    book_id: '',
    member_type: 'STUDENT' as 'STUDENT' | 'STAFF',
    member_id: '',
    loan_days: '14',
  });

  const [returnForm, setReturnForm] = useState({
    condition: 'GOOD' as 'GOOD' | 'DAMAGED' | 'LOST',
    fine_amount: '0',
    waive_fine: false,
    sync_to_fees: true,
    remarks: '',
  });

  const [auditForm, setAuditForm] = useState({
    audit_name: '',
    total_expected: '',
    total_verified: '',
    missing_count: '0',
    damaged_count: '0',
    notes: '',
  });

  const loadLibrary = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/library', { cache: 'no-store' });
      const json = await res.json();
      if (json.success) {
        setBooks(json.books || []);
        setCirculation(json.circulation || []);
        setAudits(json.audits || []);
        setStudents(json.students || []);
        setStaff(json.staff || []);
        if (json.summary) setSummary(json.summary);
      } else {
        showToast(json.error || 'Failed to load library', 'error');
      }
    } catch {
      showToast('Failed to load library', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLibrary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy('add_book');
      const res = await fetch('/api/institution/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'add_book', ...bookForm }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to catalog book');
      showToast(json.message || 'Book cataloged', 'success');
      setIsAddBookOpen(false);
      setBookForm({
        accession_no: '',
        isbn: '',
        barcode: '',
        title: '',
        author: '',
        subject: '',
        category: 'General',
        rack_location: '',
        total_copies: '1',
        unit_price: '',
        vendor_name: '',
        invoice_number: '',
      });
      await loadLibrary();
    } catch (err: any) {
      showToast(err?.message || 'Save failed', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleArchiveBook = async (book: any) => {
    try {
      setBusy(book.id);
      const nextStatus = book.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE';
      const res = await fetch('/api/institution/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'archive_book', id: book.id, status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed');
      showToast(json.message, 'success');
      await loadLibrary();
    } catch (err: any) {
      showToast(err?.message || 'Update failed', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleIssueBook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy('issue');
      const res = await fetch('/api/institution/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'issue_book', ...issueForm }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Issue failed');
      showToast(json.message, 'success');
      setIsIssueOpen(false);
      setIssueForm({ book_id: '', member_type: 'STUDENT', member_id: '', loan_days: '14' });
      await loadLibrary();
    } catch (err: any) {
      showToast(err?.message || 'Issue failed', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleRenewLoan = async (loanId: string) => {
    try {
      setBusy(loanId);
      const res = await fetch('/api/institution/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'renew_book', loan_id: loanId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Renewal failed');
      showToast(json.message, 'success');
      await loadLibrary();
    } catch (err: any) {
      showToast(err?.message || 'Renewal failed', 'error');
    } finally {
      setBusy(null);
    }
  };

  const openReturnModal = (loan: any) => {
    const overdue = Math.max(0, Number(loan.overdue_days || 0));
    const defaultFine = overdue * 5;
    setReturnTarget(loan);
    setReturnForm({
      condition: 'GOOD',
      fine_amount: String(defaultFine),
      waive_fine: false,
      sync_to_fees: loan.member_type === 'STUDENT',
      remarks: '',
    });
  };

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;
    try {
      setBusy('return');
      const res = await fetch('/api/institution/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'return_book',
          loan_id: returnTarget.id,
          condition: returnForm.condition,
          fine_amount: Number(returnForm.fine_amount) || 0,
          waive_fine: returnForm.waive_fine,
          sync_to_fees: returnForm.sync_to_fees,
          remarks: returnForm.remarks,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Return failed');
      showToast(json.message, 'success');
      setReturnTarget(null);
      await loadLibrary();
    } catch (err: any) {
      showToast(err?.message || 'Return failed', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleClearFine = async (loanId: string, mode: 'PAID' | 'WAIVE') => {
    try {
      setBusy(loanId);
      const res = await fetch('/api/institution/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clear_fine', loan_id: loanId, mode }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Update failed');
      showToast(json.message, 'success');
      await loadLibrary();
    } catch (err: any) {
      showToast(err?.message || 'Action failed', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleRunAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy('audit');
      const res = await fetch('/api/institution/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'run_audit',
          ...auditForm,
          total_expected: Number(auditForm.total_expected || summary.totalCopies),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Audit failed');
      showToast(json.message, 'success');
      setIsAuditOpen(false);
      setAuditForm({ audit_name: '', total_expected: '', total_verified: '', missing_count: '0', damaged_count: '0', notes: '' });
      await loadLibrary();
    } catch (err: any) {
      showToast(err?.message || 'Audit failed', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleExportCatalog = () => {
    const headers = ['Accession #', 'ISBN', 'Title', 'Author', 'Subject', 'Rack', 'Total', 'Available', 'Price', 'Status'];
    const rows = books.map((b) => [
      b.accession_no,
      b.isbn || '',
      `"${String(b.title || '').replace(/"/g, '""')}"`,
      `"${String(b.author || '').replace(/"/g, '""')}"`,
      b.subject || '',
      b.rack_location || '',
      b.total_copies,
      b.available_copies,
      b.unit_price,
      b.status,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `library-catalog-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const q = search.trim().toLowerCase();
  const filteredBooks = useMemo(() => {
    if (!q) return books;
    return books.filter(
      (b) =>
        String(b.title || '').toLowerCase().includes(q) ||
        String(b.author || '').toLowerCase().includes(q) ||
        String(b.isbn || '').toLowerCase().includes(q) ||
        String(b.accession_no || '').toLowerCase().includes(q) ||
        String(b.barcode || '').toLowerCase().includes(q) ||
        String(b.rack_location || '').toLowerCase().includes(q)
    );
  }, [books, q]);

  const filteredCirculation = useMemo(() => {
    if (!q) return circulation;
    return circulation.filter(
      (c) =>
        String(c.member_name || '').toLowerCase().includes(q) ||
        String(c.member_code || '').toLowerCase().includes(q) ||
        String(c.book_title || '').toLowerCase().includes(q) ||
        String(c.accession_no || '').toLowerCase().includes(q)
    );
  }, [circulation, q]);

  // No-Dues / TC & Exit Clearance Check
  const clearanceResult = useMemo(() => {
    const cq = clearanceQuery.trim().toLowerCase();
    if (!cq) return null;
    const matches = circulation.filter(
      (c) =>
        String(c.member_code || '').toLowerCase() === cq ||
        String(c.member_name || '').toLowerCase().includes(cq)
    );
    const activeBooks = matches.filter((m) => m.status === 'ISSUED');
    const unpaid = matches.filter((m) => Number(m.fine_amount || 0) > 0 && !m.fine_paid && !m.fine_waived);
    const unpaidTotal = unpaid.reduce((s, m) => s + Number(m.fine_amount || 0), 0);
    return {
      cleared: activeBooks.length === 0 && unpaidTotal === 0,
      activeBooks,
      unpaidTotal,
    };
  }, [circulation, clearanceQuery]);

  return (
    <div className="space-y-5 pb-16 max-w-7xl mx-auto">
      {/* Colored KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-indigo-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Catalog Holdings</span>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{summary.totalCopies}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{summary.totalTitles} titles · {summary.availableCopies} on shelf</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
            <BookOpen className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-cyan-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Active Loans</span>
            <div className="text-2xl font-bold text-[#0284c7] tabular-nums mt-1">{summary.activeLoans}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Checked out to members</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-cyan-50 border border-cyan-100 flex items-center justify-center text-[#0284c7]">
            <RotateCcw className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-rose-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-rose-500">Overdue Books</span>
            <div className="text-2xl font-bold text-rose-600 tabular-nums mt-1">{summary.overdueCount}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Unpaid fines: ₹{summary.unpaidFines.toLocaleString('en-IN')}</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600">
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-emerald-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-600">Stock Valuation</span>
            <div className="text-2xl font-bold text-emerald-600 tabular-nums mt-1 font-mono">
              ₹{summary.stockValue.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{audits.length} audit(s) logged</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
            <IndianRupee className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              section === 'catalog'
                ? 'Search title, ISBN, barcode, rack...'
                : 'Search member, code, book...'
            }
            className="h-8 pl-8 pr-3 rounded-lg bg-slate-50 border border-slate-200 text-xs w-60 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={loadLibrary}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
          </button>
          <button
            type="button"
            onClick={handleExportCatalog}
            className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setIsAuditOpen(true)}
            className="h-8 px-3 rounded-lg border border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-amber-800 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Log Stock Audit</span>
          </button>
          <button
            type="button"
            onClick={() => setIsAddBookOpen(true)}
            className="h-8 px-3 rounded-lg border border-indigo-200 bg-indigo-50/80 hover:bg-indigo-100 text-indigo-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Catalog Book</span>
          </button>
          <button
            type="button"
            onClick={() => setIsIssueOpen(true)}
            className="h-8 px-3.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Issue Book</span>
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* SECTION 1: CATALOG & OPAC                                 */}
      {/* ========================================================= */}
      {loading && books.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-14 text-center text-xs text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
          <span>Loading library...</span>
        </div>
      ) : section === 'catalog' ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Accession / ISBN</th>
                <th className="px-4 py-3">Title &amp; Author</th>
                <th className="px-4 py-3">Subject / Rack</th>
                <th className="px-4 py-3">Availability</th>
                <th className="px-4 py-3">Vendor / Price</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredBooks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    No books in catalog yet. Click &quot;Catalog Book&quot; to add titles.
                  </td>
                </tr>
              ) : (
                filteredBooks.map((b) => (
                  <tr key={b.id} className={cn('hover:bg-slate-50/60', b.status === 'ARCHIVED' && 'opacity-60')}>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-mono font-bold">
                        {b.accession_no}
                      </span>
                      {b.isbn && <div className="text-[10px] font-mono text-slate-400 mt-1">ISBN: {b.isbn}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{b.title}</div>
                      <div className="text-[11px] text-slate-500">{b.author}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                        {b.subject || b.category || 'General'}
                      </span>
                      {b.rack_location && (
                        <div className="text-[11px] font-mono text-[#0284c7] mt-1">Rack {b.rack_location}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'px-2.5 py-0.5 rounded-full font-mono font-bold border',
                          Number(b.available_copies) > 0
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        )}
                      >
                        {b.available_copies} / {b.total_copies} avail
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <div className="font-mono font-semibold text-slate-900">
                        ₹{Number(b.unit_price || 0).toLocaleString('en-IN')}
                      </div>
                      {b.vendor_name && <div className="text-[10px] text-slate-400">{b.vendor_name}</div>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={busy === b.id}
                        onClick={() => handleArchiveBook(b)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Archive className="w-3 h-3" />
                        <span>{b.status === 'ACTIVE' ? 'Archive' : 'Restore'}</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : section === 'circulation' ? (
        /* ========================================================= */
        /* SECTION 2: ISSUE, RENEW & RETURN                          */
        /* ========================================================= */
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Book</th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Issue / Due Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Fine</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCirculation.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    No circulation records yet. Click &quot;Issue Book&quot; to check out a title.
                  </td>
                </tr>
              ) : (
                filteredCirculation.map((c) => {
                  const overdueDays = Number(c.overdue_days || 0);
                  const isIssued = c.status === 'ISSUED';
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{c.book_title}</div>
                        <div className="font-mono text-[10px] text-indigo-600">{c.accession_no}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{c.member_name}</div>
                        <div className="text-[11px] text-slate-500">
                          <span className="font-mono">{c.member_code}</span> · {c.member_type} {c.class_label ? `(${c.class_label})` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                        <div>Out: {String(c.issue_date).slice(0, 10)}</div>
                        <div className={overdueDays > 0 ? 'text-rose-600 font-bold' : ''}>
                          Due: {String(c.due_date).slice(0, 10)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {isIssued && overdueDays > 0 ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-bold">
                            Overdue {overdueDays}d
                          </span>
                        ) : isIssued ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-cyan-50 text-[#0284c7] border border-cyan-200 font-bold">
                            Issued {c.renew_count > 0 ? `(R${c.renew_count})` : ''}
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                            {c.status}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {Number(c.fine_amount || 0) > 0 ? (
                          <span className={c.fine_paid || c.fine_waived ? 'text-slate-400 line-through' : 'text-rose-600 font-bold'}>
                            ₹{Number(c.fine_amount).toLocaleString('en-IN')}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isIssued ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy === c.id || Number(c.renew_count || 0) >= 2}
                              onClick={() => handleRenewLoan(c.id)}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer disabled:opacity-40"
                            >
                              Renew
                            </button>
                            <button
                              type="button"
                              onClick={() => openReturnModal(c)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                            >
                              Return
                            </button>
                          </div>
                        ) : Number(c.fine_amount || 0) > 0 && !c.fine_paid && !c.fine_waived ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleClearFine(c.id, 'PAID')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                            >
                              Mark Paid
                            </button>
                            <button
                              type="button"
                              onClick={() => handleClearFine(c.id, 'WAIVE')}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                            >
                              Waive
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">Closed</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* ========================================================= */
        /* SECTION 3: NO-DUES CLEARANCE & STOCK AUDITS               */
        /* ========================================================= */
        <div className="space-y-5">
          {/* TC / Exit No-Dues Clearance Checker */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900">TC &amp; Staff Exit No-Dues Clearance</h3>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={clearanceQuery}
                onChange={(e) => setClearanceQuery(e.target.value)}
                placeholder="Enter student/staff code or name..."
                className="h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs w-72 focus:outline-none focus:border-emerald-500"
              />
              {clearanceResult && (
                <div
                  className={cn(
                    'px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2',
                    clearanceResult.cleared
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  )}
                >
                  {clearanceResult.cleared ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Cleared — 0 active books &amp; ₹0 pending fines.</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4 text-rose-600" />
                      <span>
                        Blocked — {clearanceResult.activeBooks.length} unreturned book(s), ₹
                        {clearanceResult.unpaidTotal.toLocaleString('en-IN')} unpaid fine(s).
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Stock Audits Log */}
          <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Stock Audit History</h3>
              <span className="text-xs text-slate-500">{audits.length} audit(s)</span>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Audit</th>
                  <th className="px-4 py-2.5">Expected</th>
                  <th className="px-4 py-2.5">Verified</th>
                  <th className="px-4 py-2.5">Missing / Damaged</th>
                  <th className="px-4 py-2.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {audits.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      No stock audits logged yet.
                    </td>
                  </tr>
                ) : (
                  audits.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {a.audit_name}
                        {a.notes && <div className="text-[11px] font-normal text-slate-500">{a.notes}</div>}
                      </td>
                      <td className="px-4 py-2.5 font-mono">{a.total_expected}</td>
                      <td className="px-4 py-2.5 font-mono text-emerald-700 font-bold">{a.total_verified}</td>
                      <td className="px-4 py-2.5 font-mono text-rose-600">
                        {a.missing_count} missing · {a.damaged_count} damaged
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-500">
                        {String(a.audited_at).slice(0, 10)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Catalog Book */}
      {isAddBookOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setIsAddBookOpen(false)}>
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Catalog New Book</h3>
              <button type="button" onClick={() => setIsAddBookOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleAddBook} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Title *</label>
                  <input type="text" required value={bookForm.title} onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })} placeholder="Book title" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Author *</label>
                  <input type="text" required value={bookForm.author} onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })} placeholder="Author name" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ISBN</label>
                  <input type="text" value={bookForm.isbn} onChange={(e) => setBookForm({ ...bookForm, isbn: e.target.value })} placeholder="978-..." className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Accession #</label>
                  <input type="text" value={bookForm.accession_no} onChange={(e) => setBookForm({ ...bookForm, accession_no: e.target.value })} placeholder="Auto" className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Rack / Shelf</label>
                  <input type="text" value={bookForm.rack_location} onChange={(e) => setBookForm({ ...bookForm, rack_location: e.target.value })} placeholder="A-12" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Subject</label>
                  <input type="text" value={bookForm.subject} onChange={(e) => setBookForm({ ...bookForm, subject: e.target.value })} placeholder="Physics" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Copies *</label>
                  <input type="number" min="1" required value={bookForm.total_copies} onChange={(e) => setBookForm({ ...bookForm, total_copies: e.target.value })} className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unit Price (₹)</label>
                  <input type="number" min="0" value={bookForm.unit_price} onChange={(e) => setBookForm({ ...bookForm, unit_price: e.target.value })} placeholder="0" className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vendor</label>
                  <input type="text" value={bookForm.vendor_name} onChange={(e) => setBookForm({ ...bookForm, vendor_name: e.target.value })} placeholder="Supplier name" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Invoice #</label>
                  <input type="text" value={bookForm.invoice_number} onChange={(e) => setBookForm({ ...bookForm, invoice_number: e.target.value })} placeholder="INV-..." className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setIsAddBookOpen(false)} className="h-9 px-3.5 rounded-xl border border-slate-200 cursor-pointer">Cancel</button>
                <button type="submit" disabled={busy === 'add_book'} className="h-9 px-4 rounded-xl bg-indigo-600 text-white font-semibold cursor-pointer">
                  {busy === 'add_book' ? 'Saving...' : 'Save Book'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Issue Book */}
      {isIssueOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setIsIssueOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Issue Book</h3>
              <button type="button" onClick={() => setIsIssueOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleIssueBook} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Book *</label>
                <select required value={issueForm.book_id} onChange={(e) => setIssueForm({ ...issueForm, book_id: e.target.value })} className="w-full h-9 px-2.5 border border-slate-200 rounded-xl">
                  <option value="">Select available book...</option>
                  {books.filter((b) => b.status === 'ACTIVE' && Number(b.available_copies) > 0).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.accession_no} — {b.title} ({b.available_copies} avail)
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Member Type</label>
                  <select
                    value={issueForm.member_type}
                    onChange={(e) => setIssueForm({ ...issueForm, member_type: e.target.value as any, member_id: '' })}
                    className="w-full h-9 px-2.5 border border-slate-200 rounded-xl"
                  >
                    <option value="STUDENT">Student (Max 3)</option>
                    <option value="STAFF">Staff / Faculty (Max 5)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Loan Days</label>
                  <input type="number" min="1" max="90" value={issueForm.loan_days} onChange={(e) => setIssueForm({ ...issueForm, loan_days: e.target.value })} className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Member *</label>
                <select required value={issueForm.member_id} onChange={(e) => setIssueForm({ ...issueForm, member_id: e.target.value })} className="w-full h-9 px-2.5 border border-slate-200 rounded-xl">
                  <option value="">Select member...</option>
                  {(issueForm.member_type === 'STUDENT' ? students : staff).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} ({m.student_code || m.staff_code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setIsIssueOpen(false)} className="h-9 px-3.5 rounded-xl border border-slate-200 cursor-pointer">Cancel</button>
                <button type="submit" disabled={busy === 'issue'} className="h-9 px-4 rounded-xl bg-[#0284c7] text-white font-semibold cursor-pointer">
                  {busy === 'issue' ? 'Issuing...' : 'Confirm Issue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Return & Reconcile */}
      {returnTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setReturnTarget(null)}>
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Return &amp; Reconcile</h3>
              <button type="button" onClick={() => setReturnTarget(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleReturnSubmit} className="p-5 space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-bold text-slate-900">{returnTarget.book_title}</div>
                <div className="text-slate-500 mt-0.5">
                  {returnTarget.member_name} ({returnTarget.member_code}) • Overdue: {returnTarget.overdue_days || 0} day(s)
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Return Condition</label>
                  <select
                    value={returnForm.condition}
                    onChange={(e) => {
                      const cond = e.target.value as any;
                      setReturnForm((prev) => ({
                        ...prev,
                        condition: cond,
                        fine_amount: cond === 'LOST' ? String(Number(returnTarget.unit_price || 300)) : prev.fine_amount,
                      }));
                    }}
                    className="w-full h-9 px-2.5 border border-slate-200 rounded-xl"
                  >
                    <option value="GOOD">Good</option>
                    <option value="DAMAGED">Damaged</option>
                    <option value="LOST">Lost (Replacement)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Fine / Replacement (₹)</label>
                  <input type="number" min="0" value={returnForm.fine_amount} onChange={(e) => setReturnForm({ ...returnForm, fine_amount: e.target.value })} className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={returnForm.waive_fine} onChange={(e) => setReturnForm({ ...returnForm, waive_fine: e.target.checked })} />
                <span className="font-medium text-slate-700">Waive fine</span>
              </label>
              {returnTarget.member_type === 'STUDENT' && !returnForm.waive_fine && Number(returnForm.fine_amount) > 0 && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={returnForm.sync_to_fees} onChange={(e) => setReturnForm({ ...returnForm, sync_to_fees: e.target.checked })} />
                  <span className="font-semibold text-[#185adb]">Automatically sync fine to Student Fee Dues</span>
                </label>
              )}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setReturnTarget(null)} className="h-9 px-3.5 rounded-xl border border-slate-200 cursor-pointer">Cancel</button>
                <button type="submit" disabled={busy === 'return'} className="h-9 px-4 rounded-xl bg-emerald-600 text-white font-semibold cursor-pointer">
                  {busy === 'return' ? 'Saving...' : 'Confirm Return'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Log Stock Audit */}
      {isAuditOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setIsAuditOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Record Stock Audit Sweep</h3>
              <button type="button" onClick={() => setIsAuditOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleRunAudit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Audit Title *</label>
                <input type="text" required value={auditForm.audit_name} onChange={(e) => setAuditForm({ ...auditForm, audit_name: e.target.value })} placeholder="Term-End Shelf Sweep" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Expected Copies</label>
                  <input type="number" min="0" value={auditForm.total_expected || summary.totalCopies} onChange={(e) => setAuditForm({ ...auditForm, total_expected: e.target.value })} className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Verified Copies *</label>
                  <input type="number" min="0" required value={auditForm.total_verified} onChange={(e) => setAuditForm({ ...auditForm, total_verified: e.target.value })} className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Missing</label>
                  <input type="number" min="0" value={auditForm.missing_count} onChange={(e) => setAuditForm({ ...auditForm, missing_count: e.target.value })} className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Damaged</label>
                  <input type="number" min="0" value={auditForm.damaged_count} onChange={(e) => setAuditForm({ ...auditForm, damaged_count: e.target.value })} className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                <input type="text" value={auditForm.notes} onChange={(e) => setAuditForm({ ...auditForm, notes: e.target.value })} placeholder="Optional observations" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setIsAuditOpen(false)} className="h-9 px-3.5 rounded-xl border border-slate-200 cursor-pointer">Cancel</button>
                <button type="submit" disabled={busy === 'audit'} className="h-9 px-4 rounded-xl bg-amber-600 text-white font-semibold cursor-pointer">
                  {busy === 'audit' ? 'Saving...' : 'Save Audit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
