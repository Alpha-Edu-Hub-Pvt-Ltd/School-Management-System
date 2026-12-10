'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Send,
  Loader2,
  Users,
  GraduationCap,
  Briefcase,
  Sparkles,
  LayoutTemplate,
  Award,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { normalizeNoticeAudience } from '@/lib/notices';
import ModalPortal from '@/components/ui/ModalPortal';

export interface NoticeRecordItem {
  id: string;
  title: string;
  content: string;
  target_audience: string;
  priority: string;
  category?: string;
  author?: string;
  is_pinned?: boolean;
  is_banner?: boolean;
  banner_title?: string | null;
  banner_subtitle?: string | null;
  banner_tag_1?: string | null;
  banner_tag_2?: string | null;
  banner_tag_3?: string | null;
  created_at: string;
}

export interface NoticeFormState {
  title: string;
  content: string;
  target_audience: 'students' | 'teachers' | 'all';
  category: string;
  priority: string;
  is_banner: boolean;
  banner_title: string;
  banner_subtitle: string;
  banner_tag_1: string;
  banner_tag_2: string;
  banner_tag_3: string;
}

const CATEGORIES = ['Academic', 'Urgent Alert', 'Activities', 'Events', 'Fee'];

const AUDIENCE_OPTIONS: Array<{
  value: 'students' | 'teachers' | 'all';
  label: string;
  hint: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    value: 'students',
    label: 'Students',
    hint: 'Student App only',
    Icon: GraduationCap,
  },
  {
    value: 'teachers',
    label: 'Teachers',
    hint: 'Faculty App only',
    Icon: Briefcase,
  },
  {
    value: 'all',
    label: 'Both',
    hint: 'Students & Teachers',
    Icon: Users,
  },
];

function createBlankForm(initial?: NoticeRecordItem | null): NoticeFormState {
  if (!initial) {
    return {
      title: '',
      content: '',
      target_audience: 'students',
      category: 'Academic',
      priority: 'normal',
      is_banner: false,
      banner_title: '',
      banner_subtitle: '',
      banner_tag_1: '',
      banner_tag_2: '',
      banner_tag_3: '',
    };
  }

  const normalizedAud = normalizeNoticeAudience(initial.target_audience);
  const audienceChoice: 'students' | 'teachers' | 'all' =
    normalizedAud === 'teachers'
      ? 'teachers'
      : normalizedAud === 'all'
      ? 'all'
      : 'students';

  return {
    title: initial.title || '',
    content: initial.content || '',
    target_audience: audienceChoice,
    category: initial.category || 'Academic',
    priority: initial.priority || 'normal',
    is_banner: Boolean(initial.is_banner),
    banner_title: initial.banner_title ?? '',
    banner_subtitle: initial.banner_subtitle ?? '',
    banner_tag_1: initial.banner_tag_1 ?? '',
    banner_tag_2: initial.banner_tag_2 ?? '',
    banner_tag_3: initial.banner_tag_3 ?? '',
  };
}

interface NoticeComposerModalProps {
  open: boolean;
  editingNotice?: NoticeRecordItem | null;
  onClose: () => void;
  onSuccess: (mode: 'create' | 'edit') => void;
  onError: (message: string) => void;
}

export default function NoticeComposerModal({
  open,
  editingNotice = null,
  onClose,
  onSuccess,
  onError,
}: NoticeComposerModalProps) {
  const [form, setForm] = useState<NoticeFormState>(() => createBlankForm(editingNotice));
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(createBlankForm(editingNotice));
    }
  }, [open, editingNotice]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isEdit = Boolean(editingNotice);
  const hasBannerHeadline = form.banner_title.trim().length > 0;
  const hasNoticeHeadline = form.title.trim().length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedTitle = form.title.trim() || (form.is_banner ? form.banner_title.trim() : '');
    const resolvedContent =
      form.content.trim() ||
      (form.is_banner ? (form.banner_subtitle.trim() || form.banner_title.trim()) : '');

    if (!resolvedTitle) {
      onError(form.is_banner ? 'Please enter a Banner Title or Notice Title.' : 'Notice title is required.');
      return;
    }
    if (!resolvedContent) {
      onError(
        form.is_banner
          ? 'Please enter a Short Description or Notice Message.'
          : 'Notice message is required.'
      );
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        ...(isEdit ? { id: editingNotice!.id } : {}),
        title: resolvedTitle,
        content: resolvedContent,
        target_audience: form.target_audience,
        category: form.category,
        priority: form.priority,
        is_banner: form.is_banner,
        is_pinned: form.is_banner,
        banner_title: form.is_banner ? form.banner_title.trim() : '',
        banner_subtitle: form.is_banner ? form.banner_subtitle.trim() : '',
        banner_tag_1: form.is_banner ? form.banner_tag_1.trim() : '',
        banner_tag_2: form.is_banner ? form.banner_tag_2.trim() : '',
        banner_tag_3: form.is_banner ? form.banner_tag_3.trim() : '',
      };

      const res = await fetch('/api/institution/notices', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save notice');
      }
      onSuccess(isEdit ? 'edit' : 'create');
    } catch (err: any) {
      onError(err?.message || 'Failed to save notice');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[85] flex items-center justify-center p-4 sm:p-6 bg-slate-950/50 backdrop-blur-sm"
        onClick={onClose}
      >
        <div
          className="bg-white rounded-2xl w-full max-w-xl border border-slate-200 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {isEdit ? 'Edit Notice / App Banner' : 'Create Notice / App Banner'}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Choose audience and display mode.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 text-xs">
            <div className="p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
          {/* Separated Audience Selector */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1.5">
              Send To (Target Audience) <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {AUDIENCE_OPTIONS.map(({ value, label, hint, Icon }) => {
                const active = form.target_audience === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, target_audience: value }))}
                    className={cn(
                      'flex flex-col items-start gap-0.5 p-2.5 rounded-xl border text-left transition-all cursor-pointer',
                      active
                        ? 'border-[#185adb] bg-sky-50/70 text-[#185adb] ring-2 ring-[#185adb]/15'
                        : 'border-slate-200 bg-slate-50/60 text-slate-700 hover:bg-slate-100/70'
                    )}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
                    </div>
                    <span className={cn('text-[10px]', active ? 'text-[#185adb]/80' : 'text-slate-500')}>
                      {hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm((prev) => ({ ...prev, priority: e.target.value }))}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
              >
                <option value="normal">Normal</option>
                <option value="important">Important</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          {/* Standard Notice Fields (shown or used for regular circular / fallback) */}
          {!form.is_banner && (
            <>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required={!form.is_banner}
                  placeholder="Enter notice title"
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Message <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  required={!form.is_banner}
                  placeholder="Write full circular content..."
                  value={form.content}
                  onChange={(e) => setForm((prev) => ({ ...prev, content: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl resize-none focus:outline-none focus:border-[#185adb]"
                />
              </div>
            </>
          )}

          {/* Banner Option Checkbox */}
          <div
            className={cn(
              'rounded-xl border p-3.5 transition-colors',
              form.is_banner
                ? 'border-emerald-300 bg-emerald-50/40'
                : 'border-slate-200 bg-slate-50/60'
            )}
          >
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_banner}
                onChange={(e) => setForm((prev) => ({ ...prev, is_banner: e.target.checked }))}
                className="mt-0.5 rounded border-slate-300 text-[#185adb] focus:ring-[#185adb]"
              />
              <div>
                <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <LayoutTemplate className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Display as App Banner (instead of regular notice)</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  When checked, this appears in the featured Home Banner Carousel on the mobile app rather than the regular notices feed.
                </p>
              </div>
            </label>

            {/* Banner Fields (all 5 blank by default) */}
            {form.is_banner && (
              <div className="mt-3.5 pt-3.5 border-t border-emerald-200/70 space-y-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Banner Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required={form.is_banner && !hasNoticeHeadline && !hasBannerHeadline}
                    value={form.banner_title}
                    onChange={(e) => setForm((prev) => ({ ...prev, banner_title: e.target.value }))}
                    placeholder=""
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Short Description <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={2}
                    value={form.banner_subtitle}
                    onChange={(e) => setForm((prev) => ({ ...prev, banner_subtitle: e.target.value }))}
                    placeholder=""
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl resize-none focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-slate-700">Banner Highlight Spaces (Optional)</span>
                    <span className="text-[10px] text-slate-400">Shown as banner chips if filled</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500 mb-1">Space 1</label>
                      <input
                        type="text"
                        maxLength={40}
                        value={form.banner_tag_1}
                        onChange={(e) => setForm((prev) => ({ ...prev, banner_tag_1: e.target.value }))}
                        placeholder=""
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500 mb-1">Space 2</label>
                      <input
                        type="text"
                        maxLength={40}
                        value={form.banner_tag_2}
                        onChange={(e) => setForm((prev) => ({ ...prev, banner_tag_2: e.target.value }))}
                        placeholder=""
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500 mb-1">Space 3</label>
                      <input
                        type="text"
                        maxLength={40}
                        value={form.banner_tag_3}
                        onChange={(e) => setForm((prev) => ({ ...prev, banner_tag_3: e.target.value }))}
                        placeholder=""
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>
                </div>

                {/* Live Mobile Banner Preview */}
                <div className="pt-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-emerald-600" /> App Banner Preview
                  </div>
                  <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/40 p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                        {form.category}
                      </div>
                      <div className="text-sm font-bold text-slate-900 truncate">
                        {form.banner_title.trim() || 'Banner Title'}
                      </div>
                      {form.banner_subtitle.trim() ? (
                        <p className="text-[11px] text-slate-600 line-clamp-2">{form.banner_subtitle.trim()}</p>
                      ) : (
                        <p className="text-[11px] text-slate-400 italic">Short description...</p>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {[form.banner_tag_1, form.banner_tag_2, form.banner_tag_3].map((tag, i) => {
                          const t = tag.trim();
                          return t ? (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-700 text-[10px] font-semibold"
                            >
                              {t}
                            </span>
                          ) : (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded-full border border-dashed border-slate-300 text-slate-400 text-[10px]"
                            >
                              Space {i + 1}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    <div className="w-12 h-12 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Award className="w-6 h-6" />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>
                  {submitting
                    ? isEdit
                      ? 'Saving...'
                      : 'Publishing...'
                    : isEdit
                    ? 'Save Changes'
                    : form.is_banner
                    ? 'Publish Banner'
                    : 'Publish Notice'}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
}
