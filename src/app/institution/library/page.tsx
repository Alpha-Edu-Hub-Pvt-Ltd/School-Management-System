'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Library, Plus, Loader2, QrCode, X } from 'lucide-react';
import { ModuleGate } from '@/components/shared/ModuleGate';
import { SmartIdScannerModal } from '@/components/shared/SmartIdScannerModal';

export default function LibraryPage() {
  const [books, setBooks] = useState<any[]>([]);
  const [loans, setLoans] = useState<any[]>([]);
  const [tab, setTab] = useState<'catalog' | 'loans'>('catalog');
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [form, setForm] = useState({ title: '', author: '', isbn: '', category: 'General', daily_fine_rate: '5' });
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, lRes] = await Promise.all([
        fetch('/api/institution/library/books', { cache: 'no-store' }),
        fetch('/api/institution/library/loans', { cache: 'no-store' }),
      ]);
      const [bData, lData] = await Promise.all([bRes.json().catch(() => ({})), lRes.json().catch(() => ({}))]);
      if (bData.success) setBooks(bData.books || []);
      if (lData.success) setLoans(lData.loans || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/institution/library/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, daily_fine_rate: Number(form.daily_fine_rate || 5) }),
    });
    const data = await res.json();
    if (res.ok && data.success) {
      setShowAdd(false);
      setForm({ title: '', author: '', isbn: '', category: 'General', daily_fine_rate: '5' });
      setMessage(`Added "${data.book.title}" to catalog.`);
      await load();
    } else {
      setMessage(data.error || 'Failed to add book.');
    }
  };

  return (
    <ModuleGate moduleKey="library">
      <div className="space-y-6 p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
              <Library className="h-6 w-6 text-[#185adb]" />
              Library Department
            </h1>
            <p className="mt-1 text-sm text-slate-500">Catalog, book issue/return loans, overdue fines, and QR Smart ID lookup.</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setShowScanner(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <QrCode className="h-4 w-4 text-[#185adb]" />
              Scan Smart ID
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#185adb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#144bb8]"
            >
              <Plus className="h-4 w-4" />
              Add Book
            </button>
          </div>
        </div>

        <div className="flex gap-2">
          {(['catalog', 'loans'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold capitalize ${
                tab === t ? 'bg-[#185adb] text-white' : 'border border-slate-200 bg-white text-slate-600'
              }`}
            >
              {t === 'catalog' ? `Catalog (${books.length})` : `Loans (${loans.length})`}
            </button>
          ))}
        </div>

        {message && (
          <div className="rounded-xl bg-blue-50 px-4 py-2.5 text-xs font-medium text-[#185adb]">{message}</div>
        )}

        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-14 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#185adb]" />
            Loading library...
          </div>
        ) : tab === 'catalog' ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {books.map((b) => (
              <div key={b.id} className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm">
                <div className="font-semibold text-slate-900">{b.title}</div>
                <div className="mt-0.5 text-slate-500">{b.author} · {b.category}</div>
                <div className="mt-3 flex items-center justify-between text-[11px] text-slate-600">
                  <span>ISBN: {b.isbn || '—'}</span>
                  <span className="font-semibold text-emerald-700">{b.available_copies}/{b.total_copies} avail</span>
                </div>
              </div>
            ))}
            {books.length === 0 && (
              <div className="col-span-full rounded-2xl border border-slate-200 bg-white py-10 text-center text-sm text-slate-500">
                No books in the catalog yet.
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {loans.map((l) => (
              <div key={l.id} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{l.title} ({l.accession_number})</div>
                  <div className="text-slate-500">{l.borrower_name || l.borrower_id} · Due {new Date(l.due_at).toLocaleDateString()}</div>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold capitalize text-slate-700">{l.status}</span>
              </div>
            ))}
            {loans.length === 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white py-10 text-center text-sm text-slate-500">
                No book loans recorded yet.
              </div>
            )}
          </div>
        )}

        {showAdd && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <form onSubmit={handleAddBook} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-semibold text-slate-900">Add Book to Catalog</h3>
                <button type="button" onClick={() => setShowAdd(false)}><X className="h-5 w-5 text-slate-400" /></button>
              </div>
              <div className="mt-4 space-y-3 text-xs">
                <input required placeholder="Book Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                <input required placeholder="Author" value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                <input placeholder="ISBN" value={form.isbn} onChange={(e) => setForm({ ...form, isbn: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
                <input placeholder="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={() => setShowAdd(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs">Cancel</button>
                <button type="submit" className="rounded-xl bg-[#185adb] px-4 py-2 text-xs font-semibold text-white">Save Book</button>
              </div>
            </form>
          </div>
        )}

        {showScanner && (
          <SmartIdScannerModal purpose="library" onClose={() => setShowScanner(false)} />
        )}
      </div>
    </ModuleGate>
  );
}
