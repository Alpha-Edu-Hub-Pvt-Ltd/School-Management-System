'use client';

import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';

const TASK_CATEGORIES = [
  'Electrical',
  'Plumbing',
  'AC & Cooling',
  'Smartboard & IT',
  'Civil & Furniture',
  'General',
] as const;

export function TasksBoardView({ mode }: { mode: 'admin' | 'operations' }) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [tasks, setTasks] = useState<any[]>([]);
  const [repairItems, setRepairItems] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    pendingApproval: 0,
    inProgress: 0,
    submittedForReview: 0,
    completed: 0,
  });

  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [proofTarget, setProofTarget] = useState<any | null>(null);
  const [reviewTarget, setReviewTarget] = useState<any | null>(null);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);

  const [createForm, setCreateForm] = useState({
    title: '',
    category: 'Electrical',
    location: '',
    description: '',
    inventory_item_id: '',
    inventory_item_name: '',
    estimated_cost: '',
  });

  const [proofImages, setProofImages] = useState<Array<{ name: string; dataUrl: string }>>([]);
  const [actualCost, setActualCost] = useState('');
  const [completionNotes, setCompletionNotes] = useState('');

  const [reviewNotes, setReviewNotes] = useState('');
  const [pushToFinance, setPushToFinance] = useState(true);

  const loadTasks = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/tasks', { cache: 'no-store' });
      const json = await res.json();
      if (json.success) {
        setTasks(json.tasks || []);
        setRepairItems(json.repairInventoryItems || []);
        if (json.summary) setSummary(json.summary);
      }
    } catch {
      showToast('Failed to load campus tasks', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy('create');
      const res = await fetch('/api/institution/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create_task', ...createForm }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to create task');
      showToast(json.message, 'success');
      setIsCreateOpen(false);
      setCreateForm({
        title: '',
        category: 'Electrical',
        location: '',
        description: '',
        inventory_item_id: '',
        inventory_item_name: '',
        estimated_cost: '',
      });
      await loadTasks();
    } catch (err: any) {
      showToast(err?.message || 'Failed', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleAdminStatus = async (id: string, action: 'approve_task' | 'reject_task') => {
    try {
      setBusy(id);
      const res = await fetch('/api/institution/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Action failed');
      showToast(json.message, 'success');
      await loadTasks();
    } catch (err: any) {
      showToast(err?.message || 'Action failed', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleProofFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 5 - proofImages.length);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setProofImages((prev) => [...prev.slice(0, 4), { name: file.name, dataUrl: reader.result as string }]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofTarget) return;
    try {
      setBusy('proof');
      const res = await fetch('/api/institution/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit_proof',
          id: proofTarget.id,
          proof_images: proofImages,
          actual_cost: Number(actualCost || 0),
          completion_notes: completionNotes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Submission failed');
      showToast(json.message, 'success');
      setProofTarget(null);
      setProofImages([]);
      setActualCost('');
      setCompletionNotes('');
      await loadTasks();
    } catch (err: any) {
      showToast(err?.message || 'Submission failed', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleCompleteOrRework = async (action: 'complete_task' | 'request_rework') => {
    if (!reviewTarget) return;
    try {
      setBusy('review');
      const res = await fetch('/api/institution/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          id: reviewTarget.id,
          notes: reviewNotes,
          push_to_finance: pushToFinance,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Update failed');
      showToast(json.message, 'success');
      setReviewTarget(null);
      setReviewNotes('');
      await loadTasks();
    } catch (err: any) {
      showToast(err?.message || 'Update failed', 'error');
    } finally {
      setBusy(null);
    }
  };

  const visibleTasks = tasks.filter((t) => statusFilter === 'ALL' || t.status === statusFilter);

  const statusBadge = (status: string) => {
    if (status === 'PENDING_APPROVAL') return 'bg-amber-50 text-amber-800 border-amber-200';
    if (status === 'IN_PROGRESS') return 'bg-sky-50 text-[#185adb] border-sky-200';
    if (status === 'SUBMITTED_FOR_REVIEW') return 'bg-violet-50 text-violet-700 border-violet-200';
    if (status === 'COMPLETED') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    return 'bg-rose-50 text-rose-700 border-rose-200';
  };

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-amber-500 p-4 flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Awaiting Approval</span>
            <div className="text-2xl font-bold text-amber-600 tabular-nums mt-1">{summary.pendingApproval}</div>
          </div>
          <Clock className="w-5 h-5 text-amber-500" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-sky-500 p-4 flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Active Work</span>
            <div className="text-2xl font-bold text-[#185adb] tabular-nums mt-1">{summary.inProgress}</div>
          </div>
          <Wrench className="w-5 h-5 text-[#185adb]" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-violet-500 p-4 flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Proof Uploaded</span>
            <div className="text-2xl font-bold text-violet-600 tabular-nums mt-1">{summary.submittedForReview}</div>
          </div>
          <Camera className="w-5 h-5 text-violet-600" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-emerald-500 p-4 flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Verified Complete</span>
            <div className="text-2xl font-bold text-emerald-600 tabular-nums mt-1">{summary.completed}</div>
          </div>
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
        </div>
      </div>

      {/* Filter & Action Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {[
            { id: 'ALL', label: 'All' },
            { id: 'PENDING_APPROVAL', label: 'Pending Approval' },
            { id: 'IN_PROGRESS', label: 'Active Work' },
            { id: 'SUBMITTED_FOR_REVIEW', label: 'Proof Review' },
            { id: 'COMPLETED', label: 'Completed' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={cn(
                'px-3 py-1 rounded-lg font-semibold cursor-pointer',
                statusFilter === f.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={loadTasks}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
          </button>
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="h-8 px-3.5 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{mode === 'admin' ? 'Assign Task' : 'Request Repair / Task'}</span>
          </button>
        </div>
      </div>

      {/* Tasks List */}
      <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
        {loading && tasks.length === 0 ? (
          <div className="py-14 text-center text-xs text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#185adb]" />
            <span>Loading tasks...</span>
          </div>
        ) : visibleTasks.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">No tasks in this view.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleTasks.map((t) => {
              const imgs: Array<{ name: string; dataUrl: string }> = Array.isArray(t.proof_images) ? t.proof_images : [];
              return (
                <div key={t.id} className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/60">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 font-mono text-[11px] font-bold text-slate-700">
                        {t.task_code}
                      </span>
                      <span className="text-sm font-bold text-slate-900">{t.title}</span>
                      <span className={cn('px-2.5 py-0.5 rounded-full text-[10px] font-bold border', statusBadge(t.status))}>
                        {t.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                      <span>{t.category}</span>
                      {t.location && <span>· {t.location}</span>}
                      {t.inventory_item_name && (
                        <span className="px-2 py-0.5 rounded bg-violet-50 text-violet-700 text-[11px] font-medium">
                          Asset: {t.inventory_item_name}
                        </span>
                      )}
                      <span className="font-mono text-slate-700">
                        · Est: ₹{Number(t.estimated_cost || 0).toLocaleString('en-IN')}
                        {Number(t.actual_cost || 0) > 0 && ` · Actual: ₹${Number(t.actual_cost).toLocaleString('en-IN')}`}
                      </span>
                    </div>
                    {t.admin_review_notes && (
                      <div className="text-[11px] text-amber-700 font-medium">Admin Note: {t.admin_review_notes}</div>
                    )}
                    {imgs.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1.5">
                        {imgs.map((img, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setLightboxImg(img.dataUrl)}
                            className="w-12 h-12 rounded-lg border border-slate-200 overflow-hidden hover:ring-2 hover:ring-[#185adb] cursor-pointer"
                            title="Inspect proof photo"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={img.dataUrl} alt={img.name} className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Role-Based Actions */}
                  <div className="flex items-center gap-2 text-xs shrink-0">
                    {mode === 'admin' && t.status === 'PENDING_APPROVAL' && (
                      <>
                        <button
                          type="button"
                          disabled={busy === t.id}
                          onClick={() => handleAdminStatus(t.id, 'approve_task')}
                          className="px-3 py-1.5 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve Task</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy === t.id}
                          onClick={() => handleAdminStatus(t.id, 'reject_task')}
                          className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold cursor-pointer"
                        >
                          Reject
                        </button>
                      </>
                    )}

                    {mode === 'operations' && t.status === 'IN_PROGRESS' && (
                      <button
                        type="button"
                        onClick={() => {
                          setProofTarget(t);
                          setActualCost(String(Number(t.estimated_cost || 0)));
                          setProofImages([]);
                          setCompletionNotes('');
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Proof &amp; Submit</span>
                      </button>
                    )}

                    {mode === 'admin' && t.status === 'SUBMITTED_FOR_REVIEW' && (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewTarget(t);
                          setReviewNotes('');
                          setPushToFinance(Number(t.actual_cost || 0) > 0);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Review Proof &amp; Complete</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal: Create / Request Task */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setIsCreateOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {mode === 'admin' ? 'Assign Campus Task' : 'Request Maintenance / Task Approval'}
              </h3>
              <button type="button" onClick={() => setIsCreateOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreateTask} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Task / Repair Title *</label>
                <input type="text" required value={createForm.title} onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })} placeholder="Room 204 Smartboard Projector Repair" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
              </div>
              {repairItems.length > 0 && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Link Repair-Flagged Asset (Optional)</label>
                  <select
                    value={createForm.inventory_item_id}
                    onChange={(e) => {
                      const item = repairItems.find((r) => r.id === e.target.value);
                      setCreateForm((prev) => ({
                        ...prev,
                        inventory_item_id: e.target.value,
                        inventory_item_name: item ? `${item.name} (${item.asset_code})` : '',
                        location: item?.assigned_room || prev.location,
                      }));
                    }}
                    className="w-full h-9 px-2.5 border border-slate-200 rounded-xl"
                  >
                    <option value="">None / General Campus Work</option>
                    {repairItems.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.asset_code}) — {r.assigned_room || 'Store'}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select value={createForm.category} onChange={(e) => setCreateForm({ ...createForm, category: e.target.value })} className="w-full h-9 px-2.5 border border-slate-200 rounded-xl">
                    {TASK_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Estimated Cost (₹)</label>
                  <input type="number" min="0" value={createForm.estimated_cost} onChange={(e) => setCreateForm({ ...createForm, estimated_cost: e.target.value })} placeholder="0" className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Room / Location</label>
                <input type="text" value={createForm.location} onChange={(e) => setCreateForm({ ...createForm, location: e.target.value })} placeholder="Block B, Room 204" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Work Details</label>
                <textarea rows={3} value={createForm.description} onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })} placeholder="Describe issue and scope..." className="w-full p-2.5 border border-slate-200 rounded-xl" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setIsCreateOpen(false)} className="h-9 px-3.5 rounded-xl border border-slate-200 cursor-pointer">Cancel</button>
                <button type="submit" disabled={busy === 'create'} className="h-9 px-4 rounded-xl bg-[#185adb] text-white font-semibold cursor-pointer">
                  {busy === 'create' ? 'Saving...' : mode === 'admin' ? 'Assign Task' : 'Submit for Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Operations Upload Proof Images */}
      {proofTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setProofTarget(null)}>
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Upload Completion Proof — {proofTarget.task_code}</h3>
              <button type="button" onClick={() => setProofTarget(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSubmitProof} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Proof Photos (Work Done / Bill) *</label>
                <label className="flex flex-col items-center justify-center gap-1.5 p-4 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50 hover:bg-sky-50/40 cursor-pointer">
                  <ImageIcon className="w-5 h-5 text-[#185adb]" />
                  <span className="font-semibold text-slate-700">Click to select up to 5 images</span>
                  <input type="file" accept="image/*" multiple onChange={handleProofFileSelect} className="hidden" />
                </label>
                {proofImages.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {proofImages.map((img, i) => (
                      <div key={i} className="relative w-14 h-14 rounded-lg overflow-hidden border border-slate-200">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={img.dataUrl} alt={img.name} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setProofImages((prev) => prev.filter((_, idx) => idx !== i))}
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/75 text-white flex items-center justify-center text-[10px]"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Actual Cost Spent (₹)</label>
                <input type="number" min="0" value={actualCost} onChange={(e) => setActualCost(e.target.value)} className="w-full h-9 px-3 border border-slate-200 rounded-xl font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Completion Notes</label>
                <textarea rows={2} value={completionNotes} onChange={(e) => setCompletionNotes(e.target.value)} placeholder="Describe work completed..." className="w-full p-2.5 border border-slate-200 rounded-xl" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setProofTarget(null)} className="h-9 px-3.5 rounded-xl border border-slate-200 cursor-pointer">Cancel</button>
                <button type="submit" disabled={busy === 'proof' || proofImages.length === 0} className="h-9 px-4 rounded-xl bg-violet-600 text-white font-semibold cursor-pointer disabled:opacity-50">
                  {busy === 'proof' ? 'Uploading...' : 'Send for Admin Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Admin Review Proof & Mark Complete */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setReviewTarget(null)}>
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Verify Proof — {reviewTarget.task_code}</h3>
              <button type="button" onClick={() => setReviewTarget(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="font-bold text-slate-900">{reviewTarget.title}</div>
              <div className="text-slate-600">
                Actual Cost: <span className="font-mono font-bold text-slate-900">₹{Number(reviewTarget.actual_cost || 0).toLocaleString('en-IN')}</span>
                {reviewTarget.completion_notes && ` · ${reviewTarget.completion_notes}`}
              </div>
              <div className="flex flex-wrap gap-2">
                {(Array.isArray(reviewTarget.proof_images) ? reviewTarget.proof_images : []).map((img: any, i: number) => (
                  <button key={i} type="button" onClick={() => setLightboxImg(img.dataUrl)} className="w-20 h-20 rounded-xl overflow-hidden border border-slate-200 cursor-pointer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.dataUrl} alt={img.name} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
              {Number(reviewTarget.actual_cost || 0) > 0 && (
                <label className="flex items-center gap-2 cursor-pointer pt-1">
                  <input type="checkbox" checked={pushToFinance} onChange={(e) => setPushToFinance(e.target.checked)} />
                  <span className="font-semibold text-[#185adb]">Push verified bill (₹{Number(reviewTarget.actual_cost).toLocaleString('en-IN')}) to Finance Expense Ledger</span>
                </label>
              )}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Admin Review Note</label>
                <input type="text" value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} placeholder="Optional remarks or rework reason" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" disabled={busy === 'review'} onClick={() => handleCompleteOrRework('request_rework')} className="h-9 px-3.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 font-semibold inline-flex items-center gap-1 cursor-pointer">
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Request Rework</span>
                </button>
                <button type="button" disabled={busy === 'review'} onClick={() => handleCompleteOrRework('complete_task')} className="h-9 px-4 rounded-xl bg-emerald-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Mark Complete</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox */}
      {lightboxImg && (
        <div className="fixed inset-0 z-[100] bg-slate-950/85 flex items-center justify-center p-4" onClick={() => setLightboxImg(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightboxImg} alt="Task proof" className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl" />
        </div>
      )}
    </div>
  );
}
