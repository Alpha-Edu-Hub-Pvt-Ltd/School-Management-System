'use client';

import React, { useState, useEffect } from 'react';
import {
  Megaphone, Plus, Bell, Trash2, X, Check,
  AlertCircle, Loader2, Users, Calendar
} from 'lucide-react';
import { ModulePageSkeleton } from '@/components/institution/ModulePageSkeleton';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

interface NoticeItem {
  id: string;
  title: string;
  content: string;
  target_audience: string;
  priority: string;
  created_at: string;
}

export default function NoticesModule() {
  const { institution } = useInstitution();
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [newNotice, setNewNotice] = useState({
    title: '',
    content: '',
    target_audience: 'all',
    priority: 'normal',
  });

  const cacheKey = `notices_${institution?.id || 'default'}`;

  const fetchNotices = async (force = false) => {
    try {
      if (!force && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<NoticeItem[]>(cacheKey);
        if (cached) {
          setNotices(cached);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      const res = await fetch('/api/institution/notices');
      const data = await res.json();
      if (data.success) {
        const list = data.notices || [];
        setNotices(list);
        setClientNavCache(cacheKey, list);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (hasClientNavCache(cacheKey)) {
      const cached = getClientNavCache<NoticeItem[]>(cacheKey);
      if (cached) {
        setNotices(cached);
        setLoading(false);
        return;
      }
    }
    fetchNotices();
  }, [institution?.id]);

  const handlePublishNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNotice.title || !newNotice.content) return;
    try {
      setSubmitting(true);
      const res = await fetch('/api/institution/notices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newNotice),
      });
      const data = await res.json();
      if (data.success) {
        setIsAddModalOpen(false);
        setNewNotice({ title: '', content: '', target_audience: 'all', priority: 'normal' });
        invalidateClientNavCache('notices_');
        fetchNotices(true);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/institution/notices?id=${id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        invalidateClientNavCache('notices_');
        setNotices((prev) => prev.filter((n) => n.id !== id));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'urgent':
        return <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-50 text-rose-600 border border-rose-200">Urgent</span>;
      case 'important':
        return <span className="px-2.5 py-0.5 text-[10px] font-semibold rounded-full bg-amber-50 text-amber-600 border border-amber-200">Important</span>;
      default:
        return <span className="px-2.5 py-0.5 text-[10px] font-medium rounded-full bg-slate-100 text-slate-600 border border-slate-200/60">Normal</span>;
    }
  };

  return (
    <>
      <ModulePageSkeleton
        title="Notices, Circulars & Communication"
        subtitle="Digital circular publishing, parent broadcast alerts, staff notices, and PTM schedules"
        primaryActionLabel="Publish Notice"
        onPrimaryAction={() => setIsAddModalOpen(true)}
        searchPlaceholder="Search notices by title, audience, or date..."
        filterOptions={['All Notices', 'Parents', 'Staff Only', 'Students']}
        stats={[
          { label: 'Published Notices', value: notices.length.toString(), subtext: 'In Supabase database' },
          { label: 'Parent Reach Rate', value: '100%', subtext: 'Targeted SMS & Portal' },
          { label: 'Urgent Circulars', value: notices.filter(n => n.priority === 'urgent').length.toString(), subtext: 'Priority alerts' },
          { label: 'Target Scope', value: 'All / Parents', subtext: institution?.name || 'Active Tenant' },
        ]}
        columns={[
          { header: 'Circular Title & Content', accessor: 'title' },
          { header: 'Target Audience', accessor: 'target' },
          { header: 'Priority', accessor: 'priority' },
          { header: 'Published Date', accessor: 'date' },
        ]}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/60 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Circular Title & Summary</th>
                <th className="py-3 px-4">Target Audience</th>
                <th className="py-3 px-4">Priority Level</th>
                <th className="py-3 px-4">Published Date</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto text-indigo-600 mb-2" />
                    <span>Loading institutional notices from Supabase...</span>
                  </td>
                </tr>
              ) : notices.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    No active notices published yet. Click &quot;Publish Notice&quot; to broadcast.
                  </td>
                </tr>
              ) : (
                notices.map((n) => (
                  <tr key={n.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3.5 px-4 max-w-md">
                      <div className="flex items-start gap-2.5">
                        <Bell className="w-4 h-4 text-indigo-500 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="font-semibold text-slate-800 text-sm">{n.title}</p>
                          <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5 leading-relaxed">
                            {n.content}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 capitalize">
                      <span className="px-2 py-0.5 text-[11px] font-medium rounded-full bg-indigo-50 text-indigo-600 border border-indigo-100">
                        {n.target_audience}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {getPriorityBadge(n.priority)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                      {n.created_at ? new Date(n.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Today'}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => handleDelete(n.id)}
                        title="Delete circular"
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </ModulePageSkeleton>

      {/* Publish Notice Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Megaphone className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Publish Notice</h3>
                  <p className="text-xs text-slate-400">{institution?.name || 'Institutional'} Broadcast</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePublishNotice} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notice Title</label>
                <input
                  type="text"
                  required
                  value={newNotice.title}
                  onChange={(e) => setNewNotice({ ...newNotice, title: e.target.value })}
                  placeholder="e.g. Winter Vacation Schedule or PTM Alert"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Content / Message</label>
                <textarea
                  required
                  rows={4}
                  value={newNotice.content}
                  onChange={(e) => setNewNotice({ ...newNotice, content: e.target.value })}
                  placeholder="Type official notification body here..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-normal focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-none leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Audience</label>
                  <select
                    value={newNotice.target_audience}
                    onChange={(e) => setNewNotice({ ...newNotice, target_audience: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="all">All Stakeholders</option>
                    <option value="parents">Parents</option>
                    <option value="staff">Staff Only</option>
                    <option value="students">Students</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Priority</label>
                  <select
                    value={newNotice.priority}
                    onChange={(e) => setNewNotice({ ...newNotice, priority: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="normal">Normal</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent</option>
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
                  disabled={submitting}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors font-semibold shadow-xs flex items-center gap-1.5"
                >
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Publish Notice</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
