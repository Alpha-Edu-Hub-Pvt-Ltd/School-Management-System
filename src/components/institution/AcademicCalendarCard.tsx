'use client';

import React, { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Loader2,
  Award,
  Sun,
  Users,
  BookOpen,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface CalendarScheduleEvent {
  id: string;
  title: string;
  description?: string;
  event_type: string;
  event_date: string;
  target_audience?: 'all' | 'students' | 'teachers' | string;
  class_id?: string | null;
}

const EVENT_TYPE_META: Record<
  string,
  {
    label: string;
    badgeText: string;
    tileClass: string;
    numberClass: string;
    dotClass: string;
    badgePillClass: string;
    circleIconBg: string;
    icon: React.ElementType;
  }
> = {
  school: {
    label: 'Event',
    badgeText: 'EVENT',
    tileClass: 'bg-sky-50/90 border-sky-200/80 hover:bg-sky-100/70',
    numberClass: 'text-sky-700 font-semibold',
    dotClass: 'bg-[#185adb]',
    badgePillClass: 'bg-sky-50 text-[#185adb]',
    circleIconBg: 'bg-sky-50 text-[#185adb] border-sky-200/80',
    icon: Calendar,
  },
  exam: {
    label: 'Exam',
    badgeText: 'EXAM',
    tileClass: 'bg-amber-50/90 border-amber-200/80 hover:bg-amber-100/70',
    numberClass: 'text-amber-800 font-semibold',
    dotClass: 'bg-amber-500',
    badgePillClass: 'bg-amber-50 text-amber-800',
    circleIconBg: 'bg-amber-50 text-amber-700 border-amber-200/80',
    icon: Award,
  },
  holiday: {
    label: 'Holiday',
    badgeText: 'HOLIDAY',
    tileClass: 'bg-rose-50/90 border-rose-200/80 hover:bg-rose-100/70',
    numberClass: 'text-rose-700 font-semibold',
    dotClass: 'bg-rose-500',
    badgePillClass: 'bg-rose-50 text-rose-700',
    circleIconBg: 'bg-rose-50 text-rose-600 border-rose-200/80',
    icon: Sun,
  },
  meeting: {
    label: 'Meeting',
    badgeText: 'MEETING',
    tileClass: 'bg-violet-50/90 border-violet-200/80 hover:bg-violet-100/70',
    numberClass: 'text-violet-700 font-semibold',
    dotClass: 'bg-violet-500',
    badgePillClass: 'bg-violet-50 text-violet-700',
    circleIconBg: 'bg-violet-50 text-violet-600 border-violet-200/80',
    icon: Users,
  },
  class: {
    label: 'Academic',
    badgeText: 'ACADEMIC',
    tileClass: 'bg-emerald-50/90 border-emerald-200/80 hover:bg-emerald-100/70',
    numberClass: 'text-emerald-700 font-semibold',
    dotClass: 'bg-emerald-500',
    badgePillClass: 'bg-emerald-50 text-emerald-700',
    circleIconBg: 'bg-emerald-50 text-emerald-600 border-emerald-200/80',
    icon: BookOpen,
  },
};

function getEventMeta(eventType?: string) {
  const key = String(eventType || 'school').toLowerCase();
  return EVENT_TYPE_META[key] || EVENT_TYPE_META.school;
}

function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

interface AcademicCalendarCardProps {
  events: CalendarScheduleEvent[];
  onRefresh: () => Promise<void> | void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function AcademicCalendarCard({
  events,
  onRefresh,
  onSuccess,
  onError,
}: AcademicCalendarCardProps) {
  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);
  const [viewMonth, setViewMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);

  const [isEditingId, setIsEditingId] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formType, setFormType] = useState('school');
  const [formAudience, setFormAudience] = useState<'all' | 'students' | 'teachers'>('all');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const monthKey = `${viewMonth.getFullYear()}-${String(viewMonth.getMonth() + 1).padStart(2, '0')}`;
  const monthLabel = viewMonth.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarScheduleEvent[]>();
    for (const ev of events) {
      const dateStr = ev.event_date ? String(ev.event_date).slice(0, 10) : '';
      if (!dateStr) continue;
      const list = map.get(dateStr) || [];
      list.push(ev);
      map.set(dateStr, list);
    }
    return map;
  }, [events]);

  const monthEvents = useMemo(() => {
    return events
      .filter((ev) => ev.event_date && String(ev.event_date).startsWith(monthKey))
      .sort((a, b) => String(a.event_date).localeCompare(String(b.event_date)));
  }, [events, monthKey]);

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso: string | null; isSunday: boolean }> = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ day: null, iso: null, isSunday: i % 7 === 0 });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const col = (firstWeekday + d - 1) % 7;
      cells.push({ day: d, iso, isSunday: col === 0 });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, iso: null, isSunday: false });
    }
    return cells;
  }, [viewMonth]);

  const selectedDayEvents = eventsByDate.get(selectedDate) || [];

  const openNewEvent = (dateIso: string) => {
    setSelectedDate(dateIso);
    setIsEditingId(null);
    setFormTitle('');
    setFormDescription('');
    setFormType('school');
    setFormAudience('all');
    setShowEditor(true);
  };

  const openEditEvent = (ev: CalendarScheduleEvent) => {
    if (ev.event_date) setSelectedDate(String(ev.event_date).slice(0, 10));
    setIsEditingId(ev.id);
    setFormTitle(ev.title || '');
    setFormDescription(ev.description || '');
    setFormType(ev.event_type || 'school');
    const aud = String(ev.target_audience || 'all').toLowerCase();
    setFormAudience(aud === 'students' || aud === 'teachers' ? aud : 'all');
    setShowEditor(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      onError('Enter event title.');
      return;
    }
    try {
      setSaving(true);
      const isEdit = Boolean(isEditingId);
      const res = await fetch('/api/institution/calendar', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isEdit ? { id: isEditingId } : {}),
          event_date: selectedDate,
          title: formTitle.trim(),
          description: formDescription.trim(),
          event_type: formType,
          target_audience: formAudience,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save calendar event');
      }
      setShowEditor(false);
      setIsEditingId(null);
      setFormTitle('');
      setFormDescription('');
      onSuccess(isEdit ? 'Calendar updated.' : 'Event saved.');
      await onRefresh();
    } catch (err: any) {
      onError(err?.message || 'Failed to save event');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      setDeletingId(id);
      const res = await fetch(`/api/institution/calendar?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Delete failed');
      }
      if (isEditingId === id) {
        setShowEditor(false);
        setIsEditingId(null);
      }
      onSuccess('Event removed.');
      await onRefresh();
    } catch (err: any) {
      onError(err?.message || 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  const visibleScheduleRows = selectedDayEvents.length > 0 ? selectedDayEvents : monthEvents;

  return (
    <div id="academic-calendar" className="space-y-3.5">
      {/* Main Airy Calendar Card (Mobile Attendance-Log Aesthetic) */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
        {/* Clean Header: Icon + Title left, < Month Year > navigation right */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-50 text-[#185adb] flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">Academic Calendar</h3>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                setSelectedDate(todayIso);
              }}
              className="px-2 py-1 rounded-lg hover:bg-slate-50 text-xs font-semibold text-slate-800 min-w-[116px] text-center cursor-pointer"
              title="Jump to current month"
            >
              {monthLabel}
            </button>
            <button
              type="button"
              onClick={() => setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Minimalist Dot Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-medium text-slate-500 px-0.5">
          {Object.entries(EVENT_TYPE_META).map(([key, meta]) => (
            <span key={key} className="inline-flex items-center gap-1.5">
              <span className={cn('w-2 h-2 rounded-full shrink-0', meta.dotClass)} />
              <span>{meta.label}</span>
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-slate-300 shrink-0" />
            <span>Sun / Off</span>
          </span>
        </div>

        {/* Borderless Soft-Tile Calendar Matrix */}
        <div>
          <div className="grid grid-cols-7 gap-2 mb-2">
            {WEEKDAYS.map((wd) => (
              <div
                key={wd}
                className="text-center text-[11px] font-medium text-slate-400"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {calendarCells.map((cell, idx) => {
              if (!cell.day || !cell.iso) {
                return <div key={`empty-${idx}`} className="h-11" />;
              }

              const dayEvents = eventsByDate.get(cell.iso) || [];
              const primaryEvent = dayEvents[0];
              const meta = primaryEvent ? getEventMeta(primaryEvent.event_type) : null;
              const StatusIcon = meta?.icon;
              const isToday = cell.iso === todayIso;
              const isSelected = cell.iso === selectedDate;
              const tooltipTitle = dayEvents.map((ev) => ev.title).join(' • ');

              return (
                <button
                  key={cell.iso}
                  type="button"
                  title={tooltipTitle || cell.iso}
                  onClick={() => {
                    setSelectedDate(cell.iso!);
                    setShowEditor(false);
                    setIsEditingId(null);
                  }}
                  className={cn(
                    'h-11 rounded-xl border flex items-center justify-center relative transition-all cursor-pointer select-none',
                    meta
                      ? meta.tileClass
                      : cell.isSunday
                        ? 'bg-slate-50/90 border-transparent text-slate-400 hover:bg-slate-100/80'
                        : 'bg-transparent border-transparent hover:bg-slate-50 text-slate-800',
                    isSelected && 'ring-2 ring-[#185adb] ring-offset-1',
                    isToday && !isSelected && 'ring-1.5 ring-[#185adb]/60'
                  )}
                >
                  <span
                    className={cn(
                      'text-[13px] tabular-nums',
                      meta
                        ? meta.numberClass
                        : cell.isSunday
                          ? 'text-slate-400 font-medium'
                          : isToday
                            ? 'text-[#185adb] font-bold'
                            : 'text-slate-800 font-medium'
                    )}
                  >
                    {cell.day}
                  </span>

                  {/* Tiny Top-Right Status Icon Badge (matching stu-Teach mobile grid) */}
                  {meta && StatusIcon && (
                    <span
                      className={cn(
                        'absolute -top-1 -right-1 w-4 h-4 rounded-full bg-white border flex items-center justify-center shadow-2xs',
                        meta.circleIconBg
                      )}
                    >
                      {dayEvents.length > 1 ? (
                        <span className="text-[8px] font-bold leading-none">{dayEvents.length}</span>
                      ) : (
                        <StatusIcon className="w-2.5 h-2.5" />
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Date Action Bar + Inline Form */}
        <div className="pt-3 border-t border-slate-100 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-800">
                {new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-IN', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
              {selectedDate === todayIso && (
                <span className="px-2 py-0.5 rounded-full bg-sky-50 text-[#185adb] text-[10px] font-semibold">
                  Today
                </span>
              )}
              <span className="text-[11px] text-slate-400">
                {selectedDayEvents.length > 0
                  ? `${selectedDayEvents.length} scheduled`
                  : 'No events'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => openNewEvent(selectedDate)}
              className="px-3 py-1.5 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Event</span>
            </button>
          </div>

          {showEditor && (
            <form
              onSubmit={handleSave}
              className="bg-slate-50/70 rounded-xl border border-slate-200 p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">
                  {isEditingId ? 'Edit Event' : 'Add Calendar Event'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowEditor(false);
                    setIsEditingId(null);
                  }}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Title *</label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="Event title"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-medium focus:outline-none focus:border-[#185adb]"
                  >
                    <option value="school">Event</option>
                    <option value="exam">Exam</option>
                    <option value="holiday">Holiday</option>
                    <option value="meeting">Meeting</option>
                    <option value="class">Academic</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Target Audience</label>
                  <select
                    value={formAudience}
                    onChange={(e) => setFormAudience(e.target.value as 'all' | 'students' | 'teachers')}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-medium focus:outline-none focus:border-[#185adb]"
                  >
                    <option value="all">All Campus (Students &amp; Teachers)</option>
                    <option value="students">Students &amp; Parents Only</option>
                    <option value="teachers">Teachers Only</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Optional details"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg resize-none focus:outline-none focus:border-[#185adb]"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditor(false);
                    setIsEditingId(null);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-3.5 py-1.5 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>{saving ? 'Saving...' : 'Save'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Bottom Event Log Cards (Matching Mobile Daily Log Row Cards) */}
      {visibleScheduleRows.length > 0 && (
        <div className="space-y-2">
          <div className="px-1 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">
              {selectedDayEvents.length > 0 ? 'Selected Day Schedule' : `${monthLabel} Schedule`}
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              {visibleScheduleRows.length} {visibleScheduleRows.length === 1 ? 'item' : 'items'}
            </span>
          </div>

          <div className="space-y-2">
            {visibleScheduleRows.slice(0, 6).map((ev) => {
              const meta = getEventMeta(ev.event_type);
              const Icon = meta.icon;
              const dateStr = ev.event_date ? String(ev.event_date).slice(0, 10) : selectedDate;
              return (
                <div
                  key={ev.id}
                  onClick={() => {
                    setSelectedDate(dateStr);
                    openEditEvent(ev);
                  }}
                  className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] px-4 py-3 flex items-center justify-between gap-3 hover:border-slate-300 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        'w-8 h-8 rounded-full border flex items-center justify-center shrink-0',
                        meta.circleIconBg
                      )}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">{ev.title}</div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5 tabular-nums">
                        {dateStr}
                        {ev.description ? ` · ${ev.description}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={cn(
                        'px-2.5 py-1 rounded-md text-[10px] font-bold tracking-wider uppercase',
                        meta.badgePillClass
                      )}
                    >
                      {meta.badgeText}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditEvent(ev);
                      }}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      title="Edit event"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === ev.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(ev.id);
                      }}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer disabled:opacity-50"
                      title="Delete event"
                    >
                      {deletingId === ev.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
