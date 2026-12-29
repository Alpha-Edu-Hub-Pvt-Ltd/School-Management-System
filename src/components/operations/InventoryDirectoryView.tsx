'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  IndianRupee,
  Loader2,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';

export type InventorySection = 'assets' | 'movements' | 'alerts';

const ASSET_CATEGORIES = [
  'IT & Smartboards',
  'Lab Equipment',
  'Sports Kits',
  'Uniforms',
  'Furniture',
  'General',
] as const;

export function InventoryDirectoryView({ section }: { section: InventorySection }) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const [items, setItems] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [lowStockItems, setLowStockItems] = useState<any[]>([]);
  const [repairItems, setRepairItems] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    totalItems: 0,
    totalUnits: 0,
    lowStockCount: 0,
    repairCount: 0,
    totalValuation: 0,
  });

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Modals
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [stockMoveTarget, setStockMoveTarget] = useState<{ item: any; type: 'STOCK_IN' | 'STOCK_OUT' } | null>(null);
  const [assignTarget, setAssignTarget] = useState<any | null>(null);

  const [addForm, setAddForm] = useState({
    asset_code: '',
    name: '',
    category: 'IT & Smartboards',
    quantity: '1',
    min_threshold: '3',
    unit: 'pcs',
    unit_cost: '',
    condition: 'GOOD',
    assigned_room: '',
    assigned_department: '',
    assigned_staff_name: '',
    vendor_name: '',
  });

  const [moveForm, setMoveForm] = useState({
    quantity: '1',
    room_or_dept: '',
    notes: '',
  });

  const [assignForm, setAssignForm] = useState({
    assigned_room: '',
    assigned_department: '',
    assigned_staff_name: '',
    condition: 'GOOD',
  });

  const loadInventory = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/inventory', { cache: 'no-store' });
      const json = await res.json();
      if (json.success) {
        setItems(json.items || []);
        setLogs(json.logs || []);
        setLowStockItems(json.lowStockItems || []);
        setRepairItems(json.repairItems || []);
        if (json.summary) setSummary(json.summary);
      } else {
        showToast(json.error || 'Failed to load inventory', 'error');
      }
    } catch {
      showToast('Failed to load inventory', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInventory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy('add');
      const res = await fetch('/api/institution/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'add_item', ...addForm }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to add asset');
      showToast(json.message, 'success');
      setIsAddOpen(false);
      setAddForm({
        asset_code: '',
        name: '',
        category: 'IT & Smartboards',
        quantity: '1',
        min_threshold: '3',
        unit: 'pcs',
        unit_cost: '',
        condition: 'GOOD',
        assigned_room: '',
        assigned_department: '',
        assigned_staff_name: '',
        vendor_name: '',
      });
      await loadInventory();
    } catch (err: any) {
      showToast(err?.message || 'Save failed', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleStockMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockMoveTarget) return;
    try {
      setBusy('move');
      const res = await fetch('/api/institution/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'stock_move',
          id: stockMoveTarget.item.id,
          movement_type: stockMoveTarget.type,
          ...moveForm,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Update failed');
      showToast(json.message, 'success');
      setStockMoveTarget(null);
      setMoveForm({ quantity: '1', room_or_dept: '', notes: '' });
      await loadInventory();
    } catch (err: any) {
      showToast(err?.message || 'Update failed', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleAssignLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget) return;
    try {
      setBusy('assign');
      const res = await fetch('/api/institution/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assign_location',
          id: assignTarget.id,
          ...assignForm,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Assignment failed');
      showToast(json.message, 'success');
      setAssignTarget(null);
      await loadInventory();
    } catch (err: any) {
      showToast(err?.message || 'Assignment failed', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteItem = async (id: string) => {
    try {
      const res = await fetch('/api/institution/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_item', id }),
      });
      const json = await res.json();
      if (json.success) {
        showToast('Asset removed', 'success');
        await loadInventory();
      }
    } catch {
      showToast('Delete failed', 'error');
    }
  };

  const handleExportCsv = () => {
    const headers = ['Asset Code', 'Name', 'Category', 'Quantity', 'Min Alert', 'Unit', 'Unit Cost', 'Room', 'Department', 'Condition'];
    const rows = items.map((i) => [
      i.asset_code,
      `"${String(i.name || '').replace(/"/g, '""')}"`,
      i.category,
      i.quantity,
      i.min_threshold,
      i.unit,
      i.unit_cost,
      i.assigned_room || '',
      i.assigned_department || '',
      i.condition,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campus-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const q = search.trim().toLowerCase();
  const filteredItems = useMemo(() => {
    return items.filter((i) => {
      if (categoryFilter !== 'ALL' && i.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        String(i.name || '').toLowerCase().includes(q) ||
        String(i.asset_code || '').toLowerCase().includes(q) ||
        String(i.assigned_room || '').toLowerCase().includes(q) ||
        String(i.assigned_department || '').toLowerCase().includes(q)
      );
    });
  }, [items, categoryFilter, q]);

  const filteredLogs = useMemo(() => {
    if (!q) return logs;
    return logs.filter(
      (l) =>
        String(l.item_name || '').toLowerCase().includes(q) ||
        String(l.asset_code || '').toLowerCase().includes(q) ||
        String(l.room_or_dept || '').toLowerCase().includes(q)
    );
  }, [logs, q]);

  return (
    <div className="space-y-5 pb-16 max-w-7xl mx-auto">
      {/* Colored KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-violet-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Tracked Assets</span>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{summary.totalItems}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{summary.totalUnits} total units</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-violet-50 border border-violet-100 flex items-center justify-center text-violet-600">
            <Package className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-rose-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-rose-500">Low-Stock Alerts</span>
            <div className="text-2xl font-bold text-rose-600 tabular-nums mt-1">{summary.lowStockCount}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">At or below min threshold</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600">
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-amber-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-amber-600">Needs Repair</span>
            <div className="text-2xl font-bold text-amber-600 tabular-nums mt-1">{summary.repairCount}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Flagged for maintenance</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
            <Wrench className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-emerald-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-600">Stock Valuation</span>
            <div className="text-2xl font-bold text-emerald-600 tabular-nums mt-1 font-mono">
              ₹{summary.totalValuation.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{logs.length} log entries</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
            <IndianRupee className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search asset, code, room, dept..."
              className="h-8 pl-8 pr-3 rounded-lg bg-slate-50 border border-slate-200 text-xs w-56 focus:outline-none focus:border-violet-500"
            />
          </div>
          {section === 'assets' && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-8 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Categories</option>
              {ASSET_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={loadInventory}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="h-8 px-3.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Asset / Stock</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      {loading && items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-14 text-center text-xs text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-violet-600" />
          <span>Loading inventory...</span>
        </div>
      ) : section === 'assets' ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Asset</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">Room / Department</th>
                <th className="px-4 py-3">Condition</th>
                <th className="px-4 py-3 text-right">Quick Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    No assets or stock items recorded yet.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const isLow = Number(item.quantity || 0) <= Number(item.min_threshold || 0);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{item.name}</div>
                        <div className="font-mono text-[10px] text-violet-600">{item.asset_code}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 font-medium">
                          {item.category}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'px-2.5 py-0.5 rounded-full font-mono font-bold border',
                            isLow
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          )}
                        >
                          {item.quantity} {item.unit}
                        </span>
                        {isLow && (
                          <div className="text-[10px] text-rose-600 font-semibold mt-0.5">
                            Min: {item.min_threshold}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div className="font-medium">
                          {[item.assigned_room, item.assigned_department].filter(Boolean).join(' · ') || 'Central Store'}
                        </div>
                        {item.assigned_staff_name && (
                          <div className="text-[10px] text-slate-400">{item.assigned_staff_name}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-full text-[11px] font-semibold border',
                            item.condition === 'GOOD'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : item.condition === 'FAIR'
                              ? 'bg-sky-50 text-[#185adb] border-sky-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          )}
                        >
                          {item.condition}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setStockMoveTarget({ item, type: 'STOCK_IN' });
                              setMoveForm({ quantity: '1', room_or_dept: item.assigned_room || '', notes: '' });
                            }}
                            className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold cursor-pointer"
                            title="Stock In"
                          >
                            + In
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setStockMoveTarget({ item, type: 'STOCK_OUT' });
                              setMoveForm({ quantity: '1', room_or_dept: item.assigned_room || '', notes: '' });
                            }}
                            className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold cursor-pointer"
                            title="Stock Out"
                          >
                            - Out
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAssignTarget(item);
                              setAssignForm({
                                assigned_room: item.assigned_room || '',
                                assigned_department: item.assigned_department || '',
                                assigned_staff_name: item.assigned_staff_name || '',
                                condition: item.condition || 'GOOD',
                              });
                            }}
                            className="px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer inline-flex items-center gap-1"
                            title="Assign Room / Department"
                          >
                            <MapPin className="w-3 h-3" />
                            <span>Assign</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(item.id)}
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : section === 'movements' ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Asset</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Delta / Balance</th>
                <th className="px-4 py-3">Room / Dept &amp; Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    No stock-in/out movements recorded yet.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(l.created_at).toLocaleString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">{l.item_name}</div>
                      <div className="font-mono text-[10px] text-violet-600">{l.asset_code}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      {l.movement_type === 'STOCK_IN' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                          <ArrowDownLeft className="w-3 h-3" /> Stock In
                        </span>
                      ) : l.movement_type === 'STOCK_OUT' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                          <ArrowUpRight className="w-3 h-3" /> Stock Out
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-sky-50 text-[#185adb] border border-sky-200 font-semibold">
                          {l.movement_type}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono">
                      <span className={l.quantity_delta >= 0 ? 'text-emerald-700 font-bold' : 'text-rose-600 font-bold'}>
                        {l.quantity_delta > 0 ? `+${l.quantity_delta}` : l.quantity_delta}
                      </span>
                      <span className="text-slate-400 ml-2">→ Bal: {l.balance_after}</span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      <div className="font-medium text-slate-800">{l.room_or_dept || 'Central Store'}</div>
                      {l.notes && <div className="text-[11px] text-slate-400">{l.notes}</div>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* Low-Stock Alerts & Repair Queue */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-rose-200/80 overflow-hidden">
            <div className="px-5 py-3.5 bg-rose-50/60 border-b border-rose-100 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-rose-900">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <span>Low-Stock Alerts ({lowStockItems.length})</span>
              </div>
            </div>
            {lowStockItems.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">All items are above minimum stock levels.</div>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {lowStockItems.map((i) => (
                  <div key={i.id} className="p-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-slate-900">{i.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {i.asset_code} · {i.category} · Min: {i.min_threshold} {i.unit}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full font-mono font-bold bg-rose-50 text-rose-700 border border-rose-200">
                        {i.quantity} left
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setStockMoveTarget({ item: i, type: 'STOCK_IN' });
                          setMoveForm({ quantity: '5', room_or_dept: i.assigned_room || '', notes: 'Restock' });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        Restock
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-amber-200/80 overflow-hidden">
            <div className="px-5 py-3.5 bg-amber-50/60 border-b border-amber-100 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <Wrench className="w-4 h-4 text-amber-600" />
                <span>Maintenance &amp; Repair Queue ({repairItems.length})</span>
              </div>
            </div>
            {repairItems.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">No damaged or repair-flagged assets.</div>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {repairItems.map((i) => (
                  <div key={i.id} className="p-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-slate-900">{i.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {i.asset_code} · {[i.assigned_room, i.assigned_department].filter(Boolean).join(' · ') || 'Central Store'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAssignTarget(i);
                        setAssignForm({
                          assigned_room: i.assigned_room || '',
                          assigned_department: i.assigned_department || '',
                          assigned_staff_name: i.assigned_staff_name || '',
                          condition: 'GOOD',
                        });
                      }}
                      className="px-3 py-1 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer"
                    >
                      Update Condition
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Add Asset / Stock */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setIsAddOpen(false)}>
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Add School Asset / Stock</h3>
              <button type="button" onClick={() => setIsAddOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleAddItem} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Item / Asset Name *</label>
                  <input type="text" required value={addForm.name} onChange={(e) => setAddForm({ ...addForm, name: e.target.value })} placeholder="Smartboard / Microscope" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category *</label>
                  <select value={addForm.category} onChange={(e) => setAddForm({ ...addForm, category: e.target.value })} className="w-full h-9 px-2.5 border border-slate-200 rounded-xl">
                    {ASSET_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Quantity *</label>
                  <input type="number" min="0" required value={addForm.quantity} onChange={(e) => setAddForm({ ...addForm, quantity: e.target.value })} className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Min Alert</label>
                  <input type="number" min="0" value={addForm.min_threshold} onChange={(e) => setAddForm({ ...addForm, min_threshold: e.target.value })} className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unit</label>
                  <input type="text" value={addForm.unit} onChange={(e) => setAddForm({ ...addForm, unit: e.target.value })} placeholder="pcs" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unit Cost (₹)</label>
                  <input type="number" min="0" value={addForm.unit_cost} onChange={(e) => setAddForm({ ...addForm, unit_cost: e.target.value })} placeholder="0" className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Room / Lab</label>
                  <input type="text" value={addForm.assigned_room} onChange={(e) => setAddForm({ ...addForm, assigned_room: e.target.value })} placeholder="Physics Lab" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Department</label>
                  <input type="text" value={addForm.assigned_department} onChange={(e) => setAddForm({ ...addForm, assigned_department: e.target.value })} placeholder="Science" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Custodian</label>
                  <input type="text" value={addForm.assigned_staff_name} onChange={(e) => setAddForm({ ...addForm, assigned_staff_name: e.target.value })} placeholder="Staff name" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setIsAddOpen(false)} className="h-9 px-3.5 rounded-xl border border-slate-200 cursor-pointer">Cancel</button>
                <button type="submit" disabled={busy === 'add'} className="h-9 px-4 rounded-xl bg-violet-600 text-white font-semibold cursor-pointer">
                  {busy === 'add' ? 'Saving...' : 'Save Asset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Stock In / Out */}
      {stockMoveTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setStockMoveTarget(null)}>
          <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {stockMoveTarget.type === 'STOCK_IN' ? 'Stock In' : 'Issue / Stock Out'} — {stockMoveTarget.item.name}
              </h3>
              <button type="button" onClick={() => setStockMoveTarget(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleStockMove} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Quantity ({stockMoveTarget.item.unit}) *</label>
                <input type="number" min="1" required value={moveForm.quantity} onChange={(e) => setMoveForm({ ...moveForm, quantity: e.target.value })} className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Room / Department</label>
                <input type="text" value={moveForm.room_or_dept} onChange={(e) => setMoveForm({ ...moveForm, room_or_dept: e.target.value })} placeholder="Class 10-A / Sports" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                <input type="text" value={moveForm.notes} onChange={(e) => setMoveForm({ ...moveForm, notes: e.target.value })} placeholder="Reason or invoice ref" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setStockMoveTarget(null)} className="h-9 px-3.5 rounded-xl border border-slate-200 cursor-pointer">Cancel</button>
                <button type="submit" disabled={busy === 'move'} className={cn('h-9 px-4 rounded-xl text-white font-semibold cursor-pointer', stockMoveTarget.type === 'STOCK_IN' ? 'bg-emerald-600' : 'bg-rose-600')}>
                  {busy === 'move' ? 'Saving...' : 'Confirm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Assign Room / Department / Condition */}
      {assignTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setAssignTarget(null)}>
          <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Assign Location — {assignTarget.name}</h3>
              <button type="button" onClick={() => setAssignTarget(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleAssignLocation} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Room / Lab</label>
                <input type="text" value={assignForm.assigned_room} onChange={(e) => setAssignForm({ ...assignForm, assigned_room: e.target.value })} placeholder="Room 204" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Department</label>
                <input type="text" value={assignForm.assigned_department} onChange={(e) => setAssignForm({ ...assignForm, assigned_department: e.target.value })} placeholder="Computer Science" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Custodian / Staff</label>
                <input type="text" value={assignForm.assigned_staff_name} onChange={(e) => setAssignForm({ ...assignForm, assigned_staff_name: e.target.value })} placeholder="Staff in-charge" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Condition</label>
                <select value={assignForm.condition} onChange={(e) => setAssignForm({ ...assignForm, condition: e.target.value })} className="w-full h-9 px-2.5 border border-slate-200 rounded-xl">
                  <option value="GOOD">Good</option>
                  <option value="FAIR">Fair</option>
                  <option value="NEEDS_REPAIR">Needs Repair</option>
                  <option value="CONDEMNED">Condemned</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setAssignTarget(null)} className="h-9 px-3.5 rounded-xl border border-slate-200 cursor-pointer">Cancel</button>
                <button type="submit" disabled={busy === 'assign'} className="h-9 px-4 rounded-xl bg-violet-600 text-white font-semibold cursor-pointer">
                  {busy === 'assign' ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
