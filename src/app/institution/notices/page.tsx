'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Megaphone,
  Plus,
  Trash2,
  Loader2,
  RefreshCw,
  Pencil,
  Radio,
  LayoutTemplate,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { FloatingActionDock } from '@/components/institution/FloatingActionDock';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';
import { invalidateClientNavCache } from '@/lib/client-cache';
import { getNoticeAudienceLabel, getNoticeVisualStyle, normalizeNoticeAudience } from '@/lib/notices';
import NoticeComposerModal, {
  type NoticeRecordItem,
} from '@/components/institution/notices/NoticeComposerModal';

const AUDIENCE_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'students', label: 'Students' },
  { id: 'teachers', label: 'Teachers' },
  { id: 'both', label: 'Both' },
  { id: 'banners', label: 'App Banners' },
];

export default function NoticesModule() {
  const { institution } = useInstitution();
  const { showToast } = useToast();
  const [notices, setNotices] = useState<NoticeRecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [audienceFilter, setAudienceFilter] = useState('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingNotice, setEditingNotice] = useState<NoticeRecordItem | null>(null);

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
    setIsModalOpen(true);
  };

  const openEditModal = (item: NoticeRecordItem) => {
    setEditingNotice(item);
    setIsModalOpen(true);
  };

  const handleToggleBanner = async (item: NoticeRecordItem) => {
    const nextBanner = !item.is_banner;
    const res = await fetch('/api/institution/notices', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, is_banner: nextBanner, is_pinned: nextBanner }),
    });
    const data = await res.json();
    if (data.success) {
      invalidateClientNavCache('notices_');
      window.dispatchEvent(new CustomEvent('platform-data-changed'));
      showToast(
        nextBanner
          ? 'Moved to App Home Banner Carousel.'
          : 'Moved back to regular Notices feed.',
        'info'
      );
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
    if (audienceFilter === 'banners') {
      return notices.filter((n) => Boolean(n.is_banner));
    }
    if (audienceFilter === 'both') {
      return notices.filter((n) => normalizeNoticeAudience(n.target_audience) === 'all');
    }
    return notices.filter(
      (n) => normalizeNoticeAudience(n.target_audience) === audienceFilter
    );
  }, [notices, audienceFilter]);

  const activeBanners = useMemo(
    () => notices.filter((n) => Boolean(n.is_banner)),
    [notices]
  );

  return (
    <div className="space-y-4 pb-16">
      {/* Audience Filter Bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="inline-flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] text-xs flex-wrap">
          {AUDIENCE_FILTERS.map((a) => (
            <button
              key={a.id}
              onClick={() => setAudienceFilter(a.id)}
              className={cn(
                'h-8 px-3 rounded-lg font-medium transition-colors cursor-pointer',
                audienceFilter === a.id
                  ? 'bg-[#185adb] text-white font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              )}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>

      {/* Floating Action Dock */}
      <FloatingActionDock>
        <button
          onClick={fetchNotices}
          className="p-2 rounded-full text-slate-600 hover:bg-slate-100 cursor-pointer"
          title="Refresh"
        >
          <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
        </button>
        <button
          onClick={openCreateModal}
          className="px-3.5 py-1.5 rounded-full bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Broadcast</span>
        </button>
      </FloatingActionDock>

      {/* Active App Banners Summary */}
      {activeBanners.length > 0 && (
        <div className="rounded-xl border border-emerald-200/90 bg-gradient-to-r from-emerald-50/70 via-white to-teal-50/40 p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Radio className="w-4 h-4 text-emerald-600 shrink-0" />
            <div className="text-xs text-slate-700 truncate">
              <span className="font-medium text-slate-900">
                {activeBanners.length} active app banner{activeBanners.length > 1 ? 's' : ''}:
              </span>{' '}
              {activeBanners.map((b) => b.banner_title || b.title).join(' • ')}
            </div>
          </div>
          <span className="text-[11px] text-emerald-700 font-medium shrink-0">
            Banner Carousel Only
          </span>
        </div>
      )}

      {/* Notices Feed */}
      {loading && notices.length === 0 ? (
        <div className="py-16 text-center text-xs text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#185adb]" />
          Loading...
        </div>
      ) : filteredNotices.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] py-14 text-center space-y-2">
          <Megaphone className="w-7 h-7 text-slate-300 mx-auto" />
          <div className="text-xs font-semibold text-slate-600">No Notices</div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredNotices.map((n) => {
            const tags = [n.banner_tag_1, n.banner_tag_2, n.banner_tag_3].filter(
              (t): t is string => Boolean(t && t.trim())
            );
            const audienceLabel = getNoticeAudienceLabel(n.target_audience);
            const normalizedAud = normalizeNoticeAudience(n.target_audience);

            const style = getNoticeVisualStyle(n);

            return (
              <div
                key={n.id}
                className={cn(
                  'bg-white rounded-xl p-4 border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors flex items-start justify-between gap-4',
                  style.cardClass
                )}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {n.is_banner && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-semibold inline-flex items-center gap-1">
                        <LayoutTemplate className="w-3 h-3" /> App Banner
                      </span>
                    )}
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-full text-[10px] font-semibold',
                        normalizedAud === 'teachers'
                          ? 'bg-violet-50 text-violet-700'
                          : normalizedAud === 'students'
                          ? 'bg-sky-50 text-[#185adb]'
                          : 'bg-slate-100 text-slate-700'
                      )}
                    >
                      {audienceLabel}
                    </span>
                    {n.category && (
                      <span className={cn('px-2 py-0.5 rounded-full border text-[10px] font-semibold', style.categoryBadgeClass)}>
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
                  <div className={cn('text-sm font-bold', style.headingClass)}>
                    {n.is_banner && n.banner_title ? n.banner_title : n.title}
                  </div>
                  <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                    {n.is_banner && n.banner_subtitle ? n.banner_subtitle : n.content}
                  </p>
                  {n.is_banner && tags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {tags.map((tag, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-700 text-[10px] font-medium"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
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
                    onClick={() => handleToggleBanner(n)}
                    title={n.is_banner ? 'Move to regular notices' : 'Display as app banner'}
                    className={cn(
                      'p-1.5 rounded-lg border cursor-pointer',
                      n.is_banner
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'border-transparent text-slate-400 hover:bg-slate-100'
                    )}
                  >
                    <LayoutTemplate className="w-3.5 h-3.5" />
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
            );
          })}
        </div>
      )}

      <NoticeComposerModal
        open={isModalOpen}
        editingNotice={editingNotice}
        onClose={() => {
          setIsModalOpen(false);
          setEditingNotice(null);
        }}
        onSuccess={(mode) => {
          setIsModalOpen(false);
          setEditingNotice(null);
          invalidateClientNavCache('notices_');
          window.dispatchEvent(new CustomEvent('platform-data-changed'));
          showToast(
            mode === 'edit' ? 'Notice updated.' : 'Broadcast published & push alerts queued.',
            'success'
          );
          fetchNotices();
        }}
        onError={(msg) => showToast(msg, 'error')}
      />
    </div>
  );
}
