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
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface CalendarScheduleEvent {
  id: string;
  time_slot?: string;
  title: string;
  subtitle?: string;
  event_type: string;
  scheduled_date?: string;
}

const EVENT_TYPE_META: Record<
  string,
  {
    label: string;
    chipClass: string;
    cellTint: string;
    dotClass: string;
  }
> = {
  school: {
    label: 'Event',
    chipClass: 'bg-sky-50 text-[#185adb] border-sky-200',
    cellTint: 'bg-sky-50/40 border-sky-200/80',
    dotClass: 'bg-[#185adb]',
  },
  exam: {
    label: 'Exam',
    chipClass: 'bg-amber-50 text-amber-800 border-amber-200',
    cellTint: 'bg-amber-50/45 border-amber-200/80',
    dotClass: 'bg-amber-500',
  },
  holiday: {
    label: 'Holiday',
    chipClass: 'bg-rose-50 text-rose-700 border-rose-200',
    cellTint: 'bg-rose-50/45 border-rose-200/80',
    dotClass: 'bg-rose-500',
  },
  meeting: {
    label: 'Meeting',
    chipClass: 'bg-violet-50 text-violet-700 border-violet-200',
    cellTint: 'bg-violet-50/45 border-violet-200/80',
    dotClass: 'bg-violet-500',
  },
  class: {
    label: 'Academic',
    chipClass: 'bg-teal-50 text-teal-800 border-teal-200',
    cellTint: 'bg-teal-50/40 border-teal-200/80',
    dotClass: 'bg-teal-600',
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

  // Add / Edit form state for selected date
  const [isEditingId, setIsEditingId] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formType, setFormType] = useState('school');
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
      const dateStr = ev.scheduled_date ? String(ev.scheduled_date).slice(0, 10) : '';
      if (!dateStr) continue;
      const list = map.get(dateStr) || [];
      list.push(ev);
      map.set(dateStr, list);
    }
    return map;
  }, [events]);

  const monthEvents = useMemo(() => {
    return events
      .filter((ev) => ev.scheduled_date && String(ev.scheduled_date).startsWith(monthKey))
      .sort((a, b) => String(a.scheduled_date).localeCompare(String(b.scheduled_date)));
  }, [events, monthKey]);

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, iso: null });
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
    setShowEditor(true);
  };

  const openEditEvent = (ev: CalendarScheduleEvent) => {
    if (ev.scheduled_date) setSelectedDate(String(ev.scheduled_date).slice(0, 10));
    setIsEditingId(ev.id);
    setFormTitle(ev.title || '');
    setFormDescription(ev.subtitle || '');
    setFormType(ev.event_type || 'school');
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
      const res = await fetch('/api/institution/schedules', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isEdit ? { id: isEditingId } : {}),
          scheduled_date: selectedDate,
          title: formTitle.trim(),
          subtitle: formDescription.trim(),
          event_type: formType,
          time_slot: 'All Day',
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
      const res = await fetch(`/api/institution/schedules?id=${encodeURIComponent(id)}`, {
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

  return (
    <div
      id="academic-calendar"
      className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 leading-tight">Academic Calendar</h3>
            <p className="text-[11px] text-slate-500">Click day to view or edit</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() =>
              setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))
            }
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="px-3 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 min-w-[128px] text-center">
            {monthLabel}
          </div>
          <button
            type="button"
            onClick={() =>
              setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))
            }
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            aria-label="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1));
              setSelectedDate(todayIso);
            }}
            className="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[11px] font-semibold cursor-pointer"
          >
            Today
          </button>
        </div>
      </div>

      {/* Color Legend */}
      <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-semibold">
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-800">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          Today
        </span>
        {Object.entries(EVENT_TYPE_META).map(([key, meta]) => (
          <span
            key={key}
            className={cn(
              'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border',
              meta.chipClass
            )}
          >
            <span className={cn('w-2 h-2 rounded-full', meta.dotClass)} />
            {meta.label}
          </span>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="rounded-xl border border-slate-200 overflow-hidden">
        <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200">
          {WEEKDAYS.map((wd) => (
            <div
              key={wd}
              className="py-2 text-center text-[10.5px] font-bold uppercase tracking-wider text-slate-500"
            >
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 bg-white">
          {calendarCells.map((cell, idx) => {
            if (!cell.day || !cell.iso) {
              return <div key={`empty-${idx}`} className="min-h-[68px] bg-slate-50/40" />;
            }
            const dayEvents = eventsByDate.get(cell.iso) || [];
            const isToday = cell.iso === todayIso;
            const isSelected = cell.iso === selectedDate;
            const firstEventMeta = dayEvents[0] ? getEventMeta(dayEvents[0].event_type) : null;

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => {
                  setSelectedDate(cell.iso!);
                  setShowEditor(false);
                  setIsEditingId(null);
                }}
                className={cn(
                  'min-h-[68px] p-1.5 text-left flex flex-col justify-between transition-colors cursor-pointer relative',
                  isToday
                    ? 'bg-emerald-50/90 hover:bg-emerald-100/70'
                    : firstEventMeta
                    ? firstEventMeta.cellTint
                    : 'hover:bg-slate-50/90',
                  isSelected && 'ring-2 ring-inset ring-[#185adb]'
                )}
              >
                <div className="flex items-center justify-between w-full">
                  <span
                    className={cn(
                      'text-[11px] font-bold px-1.5 py-0.5 rounded-md leading-none',
                      isToday
                        ? 'bg-emerald-600 text-white'
                        : isSelected
                        ? 'bg-[#185adb] text-white'
                        : 'text-slate-700'
                    )}
                  >
                    {cell.day}
                  </span>
                  {dayEvents.length > 0 && (
                    <span className="text-[9.5px] font-bold text-slate-500">
                      {dayEvents.length > 1 ? `+${dayEvents.length}` : ''}
                    </span>
                  )}
                </div>

                <div className="space-y-0.5 mt-1 w-full">
                  {dayEvents.slice(0, 2).map((ev) => {
                    const meta = getEventMeta(ev.event_type);
                    return (
                      <div
                        key={ev.id}
                        className={cn(
                          'text-[9.5px] font-semibold px-1 py-0.5 rounded border truncate leading-tight',
                          meta.chipClass
                        )}
                      >
                        {ev.title}
                      </div>
                    );
                  })}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Panel & Inline Editor */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3 text-xs">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-900">
              {new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-IN', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </span>
            {selectedDate === todayIso && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                Today
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => openNewEvent(selectedDate)}
            className="px-3 py-1.5 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Event</span>
          </button>
        </div>

        {/* Selected Date Events */}
        {selectedDayEvents.length === 0 && !showEditor ? (
          <p className="text-slate-500 text-[11px]">No events on this date.</p>
        ) : (
          <div className="space-y-2">
            {selectedDayEvents.map((ev) => {
              const meta = getEventMeta(ev.event_type);
              return (
                <div
                  key={ev.id}
                  className="bg-white rounded-xl border border-slate-200 p-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full border text-[10px] font-bold',
                          meta.chipClass
                        )}
                      >
                        {meta.label}
                      </span>
                      <span className="font-bold text-slate-900">{ev.title}</span>
                    </div>
                    {ev.subtitle && (
                      <p className="text-[11px] text-slate-600">{ev.subtitle}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditEvent(ev)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                      title="Edit event"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === ev.id}
                      onClick={() => handleDelete(ev.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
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
        )}

        {/* Inline Event Editor */}
        {showEditor && (
          <form
            onSubmit={handleSave}
            className="bg-white rounded-xl border border-slate-300 p-3.5 space-y-3 shadow-2xs"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">
                {isEditingId ? 'Edit Calendar Event' : 'Set Calendar Event'}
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
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Type</label>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium focus:outline-none focus:border-[#185adb]"
                >
                  <option value="school">Event</option>
                  <option value="exam">Exam</option>
                  <option value="holiday">Holiday</option>
                  <option value="meeting">Meeting</option>
                  <option value="class">Academic</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Description</label>
              <textarea
                rows={2}
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Event description"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg resize-none focus:outline-none focus:border-[#185adb]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowEditor(false);
                  setIsEditingId(null);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>{saving ? 'Saving...' : 'Save'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Month Highlights List */}
        {monthEvents.length > 0 && (
          <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              {monthLabel} Schedule ({monthEvents.length})
            </span>
            <div className="flex flex-wrap gap-1.5">
              {monthEvents.map((ev) => {
                const meta = getEventMeta(ev.event_type);
                const d = ev.scheduled_date ? String(ev.scheduled_date).slice(8, 10) : '';
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => openEditEvent(ev)}
                    className={cn(
                      'px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer hover:opacity-85',
                      meta.chipClass
                    )}
                  >
                    <span className="font-mono">{d}</span>
                    <span>•</span>
                    <span className="truncate max-w-[140px]">{ev.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
