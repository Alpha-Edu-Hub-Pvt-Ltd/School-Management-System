'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Megaphone, Plus, Trash2, X, Loader2, Pin, RefreshCw, Pencil, Radio, Send
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';
import { invalidateClientNavCache } from '@/lib/client-cache';

interface NoticeItem {
  id: string;
  title: string;
  content: string;
  target_audience: string;
  priority: string;
  category?: string;
  author?: string;
  is_pinned?: boolean;
  created_at: string;
}

const AUDIENCES = [
  { id: 'all', label: 'All' },
  { id: 'students', label: 'Students' },
  { id: 'teachers', label: 'Teachers' },
  { id: 'parents', label: 'Parents' },
  { id: 'pinned', label: 'Banners & Urgent' },
];

const CATEGORIES = ['Academic', 'Urgent Alert', 'Activities', 'Events', 'Fee'];

export default function NoticesModule() {
  const { institution } = useInstitution();
  const { showToast } = useToast();
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [availableClasses, setAvailableClasses] = useState<Array<{ id: string; class_grade: string; section: string; class_label?: string | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [audienceFilter, setAudienceFilter] = useState('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingNotice, setEditingNotice] = useState<NoticeItem | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [newNotice, setNewNotice] = useState({
    title: '',
    content: '',
    target_audience: 'all',
    category: 'Academic',
    priority: 'normal',
    is_pinned: false,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsAddModalOpen(false);
        setEditingNotice(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    fetch('/api/institution/classes')
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.classes)) setAvailableClasses(d.classes);
      })
      .catch(() => {});
  }, [institution?.id]);

  const fetchNotices = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/notices');
      const data = await res.json();
      if (data.success) setNotices(data.notices || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotices();
  }, [institution?.id]);

  const openCreateModal = () => {
    setEditingNotice(null);
    setNewNotice({
      title: '',
      content: '',
      target_audience: 'all',
      category: 'Academic',
      priority: 'normal',
      is_pinned: false,
    });
    setIsAddModalOpen(true);
  };

  const openEditModal = (item: NoticeItem) => {
    setEditingNotice(item);
    setNewNotice({
      title: item.title,
      content: item.content,
      target_audience: item.target_audience || 'all',
      category: item.category || 'Academic',
      priority: item.priority || 'normal',
      is_pinned: Boolean(item.is_pinned),
    });
    setIsAddModalOpen(true);
  };

  const handlePublishNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNotice.title.trim() || !newNotice.content.trim()) return;
    try {
      setSubmitting(true);
      const isEdit = Boolean(editingNotice);
      const res = await fetch('/api/institution/notices', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isEdit ? { id: editingNotice!.id, ...newNotice } : newNotice),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save notice');
      }
      setIsAddModalOpen(false);
      setEditingNotice(null);
      setNewNotice({ title: '', content: '', target_audience: 'all', category: 'Academic', priority: 'normal', is_pinned: false });
      invalidateClientNavCache('notices_');
      window.dispatchEvent(new CustomEvent('platform-data-changed'));
      showToast(isEdit ? 'Notice updated.' : 'Broadcast published & push alerts queued.', 'success');
      fetchNotices();
    } catch (err: any) {
      showToast(err.message || 'Failed to save notice', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePin = async (item: NoticeItem) => {
    const res = await fetch('/api/institution/notices', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, is_pinned: !item.is_pinned }),
    });
    const data = await res.json();
    if (data.success) {
      invalidateClientNavCache('notices_');
      window.dispatchEvent(new CustomEvent('platform-data-changed'));
      showToast(item.is_pinned ? 'Removed from interactive banners.' : 'Pinned as interactive dashboard banner.', 'info');
      fetchNotices();
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/institution/notices?id=${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      invalidateClientNavCache('notices_');
      window.dispatchEvent(new CustomEvent('platform-data-changed'));
      setNotices((prev) => prev.filter((n) => n.id !== id));
      showToast('Notice deleted.', 'info');
    }
  };

  const filteredNotices = useMemo(() => {
    if (audienceFilter === 'all') return notices;
    if (audienceFilter === 'pinned') {
      return notices.filter((n) => n.is_pinned || n.priority === 'urgent' || n.priority === 'important');
    }
    return notices.filter((n) => String(n.target_audience || 'all').toLowerCase() === audienceFilter);
  }, [notices, audienceFilter]);

  const activeBanners = useMemo(
    () => notices.filter((n) => n.is_pinned || n.priority === 'urgent'),
    [notices]
  );

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-12">
      {/* Action Toolbar */}
      <div className="flex items-center justify-between gap-3 flex-wrap pb-2 border-b border-slate-200/70">
        <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 text-xs">
          {AUDIENCES.map((a) => (
            <button
              key={a.id}
              onClick={() => setAudienceFilter(a.id)}
              className={cn(
                'px-3 py-1 rounded-lg font-medium cursor-pointer',
                audienceFilter === a.id ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600 hover:bg-slate-50'
              )}
            >
              {a.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchNotices}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
          </button>
          <button
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Broadcast</span>
          </button>
        </div>
      </div>

      {/* Active Interactive Banners Summary */}
      {activeBanners.length > 0 && (
        <div className="rounded-2xl border border-sky-200 bg-gradient-to-r from-sky-50/80 via-white to-indigo-50/40 p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Radio className="w-4 h-4 text-[#185adb] shrink-0" />
            <div className="text-xs text-slate-700 truncate">
              <span className="font-medium text-slate-900">{activeBanners.length} active dashboard banner{activeBanners.length > 1 ? 's' : ''}:</span>{' '}
              {activeBanners.map((b) => b.title).join(' • ')}
            </div>
          </div>
          <span className="text-[11px] text-[#185adb] font-medium shrink-0">Live on Admin &amp; Mobile</span>
        </div>
      )}

      {/* Notices Feed */}
      {loading && notices.length === 0 ? (
        <div className="py-16 text-center text-xs text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#185adb]" />
          Loading...
        </div>
      ) : filteredNotices.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-14 text-center space-y-2">
          <Megaphone className="w-7 h-7 text-slate-300 mx-auto" />
          <div className="text-xs font-semibold text-slate-600">No Notices</div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredNotices.map((n) => (
            <div
              key={n.id}
              className={cn(
                'bg-white rounded-2xl p-4 border transition-colors flex items-start justify-between gap-4',
                n.is_pinned ? 'border-sky-300 bg-sky-50/20' : 'border-slate-200'
              )}
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {n.is_pinned && (
                    <span className="px-2 py-0.5 rounded-full bg-sky-100 text-[#185adb] text-[10px] font-semibold inline-flex items-center gap-1">
                      <Pin className="w-3 h-3" /> Pinned
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold capitalize">
                    {n.target_audience || 'all'}
                  </span>
                  {n.category && (
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-semibold">
                      {n.category}
                    </span>
                  )}
                  <span
                    className={cn(
                      'px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize',
                      n.priority === 'urgent'
                        ? 'bg-rose-50 text-rose-700'
                        : n.priority === 'important'
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-slate-100 text-slate-600'
                    )}
                  >
                    {n.priority}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {String(n.created_at || '').slice(0, 10)}
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-900">{n.title}</div>
                <p className="text-xs text-slate-600 whitespace-pre-line">{n.content}</p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => openEditModal(n)}
                  title="Edit notice"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleTogglePin(n)}
                  title={n.is_pinned ? 'Unpin banner' : 'Pin as banner'}
                  className={cn(
                    'p-1.5 rounded-lg border cursor-pointer',
                    n.is_pinned
                      ? 'bg-sky-50 border-sky-200 text-[#185adb]'
                      : 'border-transparent text-slate-400 hover:bg-slate-100'
                  )}
                >
                  <Pin className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleDelete(n.id)}
                  title="Delete"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Notice Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl w-full max-w-md border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingNotice ? 'Edit Notice / Broadcast' : 'New Notice / Broadcast'}
              </h3>
              <button
                onClick={() => {
                  setIsAddModalOpen(false);
                  setEditingNotice(null);
                }}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePublishNotice} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={newNotice.title}
                  onChange={(e) => setNewNotice({ ...newNotice, title: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Audience</label>
                  <select
                    value={newNotice.target_audience}
                    onChange={(e) => setNewNotice({ ...newNotice, target_audience: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                  >
                    <option value="all">All</option>
                    <option value="students">Students</option>
                    <option value="teachers">Teachers</option>
                    <option value="parents">Parents</option>
                    {availableClasses.map((cls) => {
                      const label = cls.class_label || `${cls.class_grade} - ${cls.section}`;
                      return (
                        <option key={cls.id} value={label}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={newNotice.category}
                    onChange={(e) => setNewNotice({ ...newNotice, category: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                  >
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Priority</label>
                  <select
                    value={newNotice.priority}
                    onChange={(e) => setNewNotice({ ...newNotice, priority: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                  >
                    <option value="normal">Normal</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Message *</label>
                <textarea
                  rows={4}
                  required
                  value={newNotice.content}
                  onChange={(e) => setNewNotice({ ...newNotice, content: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl resize-none"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newNotice.is_pinned}
                  onChange={(e) => setNewNotice({ ...newNotice, is_pinned: e.target.checked })}
                  className="rounded border-slate-300"
                />
                <span className="font-medium text-slate-700">Pin Notice</span>
              </label>
              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setIsAddModalOpen(false)} className="px-4 py-2 rounded-xl text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {submitting
                      ? editingNotice
                        ? 'Saving...'
                        : 'Publishing...'
                      : editingNotice
                      ? 'Save Changes'
                      : 'Publish Broadcast'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
