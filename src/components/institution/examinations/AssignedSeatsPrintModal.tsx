'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X, Printer, LayoutGrid, Table2, Building2, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  PrintableExamInfo,
  PrintableExamRoom,
  PrintableInstitutionInfo,
  PrintableSeatRecord,
  SeatingPrintLayout,
  SeatingPrintScope,
  filterPrintableSeats,
  formatPrintDate,
  groupSeatsByHall,
  printAssignedSeatsDocument,
  sanitizeBrandColor,
  sanitizeLogoUrl,
  shouldUseLandscapeForSeatingPrint,
} from '@/lib/examSeatingPrint';

interface AssignedSeatsPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  institution?: PrintableInstitutionInfo | null;
  exam?: PrintableExamInfo | null;
  rooms: PrintableExamRoom[];
  seatingData: PrintableSeatRecord[];
  selectedRoomNumber?: string;
  classFilter?: string;
  searchQuery?: string;
  onError?: (message: string) => void;
}

const PREVIEW_CLASS_COLORS = [
  'bg-blue-50 border-blue-200 text-blue-900',
  'bg-emerald-50 border-emerald-200 text-emerald-900',
  'bg-violet-50 border-violet-200 text-violet-900',
  'bg-amber-50 border-amber-200 text-amber-900',
  'bg-rose-50 border-rose-200 text-rose-900',
  'bg-sky-50 border-sky-200 text-sky-900',
];

export function AssignedSeatsPrintModal({
  isOpen,
  onClose,
  institution,
  exam,
  rooms,
  seatingData,
  selectedRoomNumber = '',
  classFilter = 'All',
  searchQuery = '',
  onError,
}: AssignedSeatsPrintModalProps) {
  const distinctRooms = useMemo(() => {
    const nums = new Set<string>();
    for (const s of seatingData) {
      if (exam?.id && s.exam_id && s.exam_id !== exam.id) continue;
      nums.add(String(s.room_number ?? '').trim() || 'General');
    }
    return Array.from(nums).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [seatingData, exam?.id]);

  const hasActiveFilter = Boolean((classFilter && classFilter !== 'All') || searchQuery.trim());
  const defaultScope: SeatingPrintScope =
    selectedRoomNumber && distinctRooms.includes(selectedRoomNumber) ? 'current_room' : 'all_rooms';

  const [scope, setScope] = useState<SeatingPrintScope>(defaultScope);
  const [layout, setLayout] = useState<SeatingPrintLayout>('table');
  const [applyFilters, setApplyFilters] = useState<boolean>(hasActiveFilter);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setScope(
      selectedRoomNumber && distinctRooms.includes(selectedRoomNumber) ? 'current_room' : 'all_rooms'
    );
    setApplyFilters(hasActiveFilter);
    setPrintError(null);
  }, [isOpen, selectedRoomNumber, distinctRooms, hasActiveFilter]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredSeats = useMemo(
    () =>
      filterPrintableSeats({
        seats: seatingData,
        examId: exam?.id ?? null,
        scope,
        roomNumber: selectedRoomNumber,
        applyFilters,
        classFilter,
        searchQuery,
      }),
    [seatingData, exam?.id, scope, selectedRoomNumber, applyFilters, classFilter, searchQuery]
  );

  const halls = useMemo(() => groupSeatsByHall(filteredSeats, rooms), [filteredSeats, rooms]);
  const landscape = useMemo(() => shouldUseLandscapeForSeatingPrint(halls, layout), [halls, layout]);

  const filterSummary = useMemo(() => {
    if (!applyFilters) return null;
    const parts: string[] = [];
    if (classFilter && classFilter !== 'All') parts.push(`Class ${classFilter}`);
    if (searchQuery.trim()) parts.push(`Search "${searchQuery.trim()}"`);
    return parts.length > 0 ? parts.join(' · ') : null;
  }, [applyFilters, classFilter, searchQuery]);

  if (!isOpen) return null;

  const brandColor = sanitizeBrandColor(institution?.primary_color);
  const safeLogoUrl = sanitizeLogoUrl(institution?.logo_url);
  const instName =
    String(institution?.name ?? '').trim() ||
    String(institution?.app_display_name ?? '').trim() ||
    'Institution';
  const instAddress = Array.from(
    new Set(
      [institution?.location, institution?.city, institution?.state]
        .map((v) => String(v ?? '').trim())
        .filter(Boolean)
    )
  ).join(', ');
  const examTitle = String(exam?.title ?? '').trim() || 'Examination Seating Plan';
  const examDates = [formatPrintDate(exam?.start_date), formatPrintDate(exam?.end_date)]
    .filter(Boolean)
    .filter((v, idx, arr) => idx === 0 || v !== arr[0])
    .join(' – ');

  const handlePrint = async () => {
    if (filteredSeats.length === 0 || printing) return;
    setPrinting(true);
    setPrintError(null);
    try {
      await printAssignedSeatsDocument({
        institution,
        exam,
        seats: filteredSeats,
        rooms,
        layout,
        filterSummary,
      });
    } catch (err: any) {
      const msg = err?.message || 'Unable to open print preview.';
      setPrintError(msg);
      onError?.(msg);
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="assigned-seats-print-title"
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="assigned-seats-print-title"
              className="text-sm font-bold text-slate-900 flex items-center gap-2"
            >
              <Printer className="w-4 h-4 text-[#185adb]" />
              <span>Print Assigned Seating Plan</span>
            </h2>
            <p className="text-[11px] text-slate-500 truncate mt-0.5">
              A4 {landscape ? 'Landscape' : 'Portrait'} · {halls.length} Hall{halls.length === 1 ? '' : 's'} · {filteredSeats.length} Seat{filteredSeats.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              disabled={filteredSeats.length === 0 || printing}
              className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#144ab8] disabled:bg-slate-300 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{printing ? 'Preparing...' : 'Print / Save PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Options Toolbar */}
        <div className="px-5 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {/* Scope */}
            {distinctRooms.length > 0 && selectedRoomNumber && (
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setScope('current_room')}
                  className={cn(
                    'px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-colors',
                    scope === 'current_room' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  Hall {selectedRoomNumber}
                </button>
                <button
                  type="button"
                  onClick={() => setScope('all_rooms')}
                  className={cn(
                    'px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-colors',
                    scope === 'all_rooms' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  All Halls ({distinctRooms.length})
                </button>
              </div>
            )}

            {/* Layout */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setLayout('table')}
                className={cn(
                  'px-2.5 py-1 rounded-lg font-medium flex items-center gap-1 cursor-pointer transition-colors',
                  layout === 'table' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                )}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Register Table</span>
              </button>
              <button
                type="button"
                onClick={() => setLayout('grid')}
                className={cn(
                  'px-2.5 py-1 rounded-lg font-medium flex items-center gap-1 cursor-pointer transition-colors',
                  layout === 'grid' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                )}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Desk Grid</span>
              </button>
            </div>
          </div>

          {hasActiveFilter && (
            <label className="inline-flex items-center gap-2 text-[11.5px] font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={applyFilters}
                onChange={(e) => setApplyFilters(e.target.checked)}
                className="rounded border-slate-300 text-[#185adb] focus:ring-[#185adb]"
              />
              <span>
                Apply active filters
                {classFilter !== 'All' ? ` (${classFilter})` : ''}
                {searchQuery.trim() ? ` · "${searchQuery.trim()}"` : ''}
              </span>
            </label>
          )}
        </div>

        {printError && (
          <div className="mx-5 mt-3 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{printError}</span>
          </div>
        )}

        {/* Live A4 Sheet Preview */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6 space-y-5">
          {halls.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center text-xs text-slate-500 max-w-2xl mx-auto">
              No assigned seating records match the selected examination, hall, and filters.
            </div>
          ) : (
            halls.map((hall, hallIdx) => (
              <article
                key={hall.roomNumber}
                className={cn(
                  'bg-white mx-auto rounded-lg shadow-sm border border-slate-200 p-5 sm:p-7 space-y-4',
                  landscape ? 'max-w-[1040px]' : 'max-w-[790px]'
                )}
              >
                {/* Preview Branding Header */}
                <div
                  className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b-2"
                  style={{ borderBottomColor: brandColor }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {safeLogoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={safeLogoUrl}
                        alt={`${instName} logo`}
                        className="w-10 h-10 object-contain rounded-lg border border-slate-200 bg-white shrink-0"
                      />
                    ) : (
                      <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: brandColor }}
                      >
                        <Building2 className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-extrabold text-slate-900 break-words">
                        {instName}
                      </div>
                      {instAddress && (
                        <div className="text-[11px] text-slate-500 break-words">{instAddress}</div>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className="inline-block px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase text-white"
                      style={{ backgroundColor: brandColor }}
                    >
                      Examination Seating Plan
                    </span>
                    {(exam?.academic_year || institution?.current_academic_year) && (
                      <div className="text-[11px] text-slate-600 mt-1">
                        Academic Year:{' '}
                        <strong>{exam?.academic_year || institution?.current_academic_year}</strong>
                      </div>
                    )}
                  </div>
                </div>

                {/* Exam Metadata */}
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
                  <div>
                    <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                      Examination
                    </div>
                    <div className="font-bold text-slate-900 break-words">{examTitle}</div>
                  </div>
                  {(exam?.phase || exam?.exam_type) && (
                    <div>
                      <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                        Term / Phase
                      </div>
                      <div className="font-bold text-slate-900">{exam?.phase || exam?.exam_type}</div>
                    </div>
                  )}
                  {examDates && (
                    <div>
                      <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                        Exam Dates
                      </div>
                      <div className="font-bold text-slate-900">{examDates}</div>
                    </div>
                  )}
                  <div>
                    <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                      Scope
                    </div>
                    <div className="font-bold text-slate-900">
                      {halls.length === 1
                        ? `Hall ${hall.roomNumber} (${hall.seats.length})`
                        : `Hall ${hallIdx + 1} of ${halls.length}`}
                    </div>
                  </div>
                  {filterSummary && (
                    <div className="col-span-full pt-2 border-t border-dashed border-slate-300 text-[10.5px] text-slate-700 font-medium">
                      Applied filter: {filterSummary}
                    </div>
                  )}
                </div>

                {/* Hall Banner */}
                <div
                  className="bg-slate-100/80 border border-slate-300 border-l-4 rounded-md px-3.5 py-2 space-y-1.5"
                  style={{ borderLeftColor: brandColor }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-slate-900">
                        Hall {hall.roomNumber}
                        {hall.roomName ? ` — ${hall.roomName}` : ''}
                      </div>
                      {(hall.building || hall.floor) && (
                        <div className="text-[10.5px] text-slate-600">
                          {[hall.building, hall.floor].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-800">
                      Allocated: <strong>{hall.seats.length}</strong>
                      {hall.capacity ? ` / ${hall.capacity}` : ''}
                    </div>
                  </div>
                  {hall.classCounts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-200/90">
                      {hall.classCounts.map((cc) => (
                        <span
                          key={cc.label}
                          className="px-2 py-0.5 bg-white border border-slate-300 rounded text-[10px] text-slate-700"
                        >
                          {cc.label}: <strong>{cc.count}</strong>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Seating Content */}
                {layout === 'table' ? (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-[11px] table-fixed">
                      <thead>
                        <tr className="bg-slate-50 text-slate-700 text-[9.5px] uppercase tracking-wider">
                          <th className="border border-slate-400 px-2 py-1.5 w-[5%] text-center">#</th>
                          <th className="border border-slate-400 px-2 py-1.5 w-[10%] text-left">Seat</th>
                          <th className="border border-slate-400 px-2 py-1.5 w-[7%] text-center">Desk</th>
                          <th className="border border-slate-400 px-2 py-1.5 w-[9%] text-center">Roll #</th>
                          <th className="border border-slate-400 px-2 py-1.5 w-[13%] text-left">Student Code</th>
                          <th className="border border-slate-400 px-2 py-1.5 w-[24%] text-left">Student Name</th>
                          <th className="border border-slate-400 px-2 py-1.5 w-[12%] text-left">Class / Sec</th>
                          <th className="border border-slate-400 px-2 py-1.5 w-[20%] text-left">Signature</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hall.seats.map((seat, idx) => {
                          const classLbl =
                            [seat.class_grade, seat.section].map((p) => String(p ?? '').trim()).filter(Boolean).join('-') || '—';
                          return (
                            <tr key={seat.id || `${hall.roomNumber}-${idx}`} className={idx % 2 === 1 ? 'bg-slate-50/70' : ''}>
                              <td className="border border-slate-300 px-2 py-1.5 text-center text-slate-600">{idx + 1}</td>
                              <td className="border border-slate-300 px-2 py-1.5 font-mono text-[10px] font-bold">
                                {String(seat.seat_label ?? '').trim() || (seat.desk_number != null ? `D${seat.desk_number}` : '—')}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5 font-mono text-[10px] text-center">
                                {seat.desk_number != null && String(seat.desk_number).trim() !== '' ? seat.desk_number : '—'}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5 font-mono text-[10px] text-center">
                                {seat.roll_number != null && String(seat.roll_number).trim() !== '' ? seat.roll_number : '—'}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5 font-mono text-[10px] break-words">
                                {String(seat.admission_number ?? '').trim() || '—'}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5 font-semibold text-slate-900 break-words">
                                {String(seat.student_name ?? '').trim() || '—'}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5 break-words">{classLbl}</td>
                              <td className="border border-slate-300 px-2 py-1.5">&nbsp;</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div
                    className="grid gap-2"
                    style={{ gridTemplateColumns: `repeat(${hall.colCount}, minmax(0, 1fr))` }}
                  >
                    {hall.seats.map((seat, idx) => {
                      const classLbl =
                        [seat.class_grade, seat.section].map((p) => String(p ?? '').trim()).filter(Boolean).join('-') || '—';
                      const cIdx = hall.classCounts.findIndex((c) => c.label === classLbl);
                      const colorCls = PREVIEW_CLASS_COLORS[(cIdx >= 0 ? cIdx : 0) % PREVIEW_CLASS_COLORS.length];
                      return (
                        <div
                          key={seat.id || `${hall.roomNumber}-${idx}`}
                          className={cn('border rounded-md p-2 text-center', colorCls)}
                        >
                          <div className="flex items-center justify-between text-[9px] font-mono opacity-80 border-b border-dashed border-current pb-0.5 mb-1">
                            <span className="font-bold">
                              {String(seat.seat_label ?? '').trim() || (seat.desk_number != null ? `D${seat.desk_number}` : '—')}
                            </span>
                            {seat.desk_number != null && String(seat.desk_number).trim() !== '' && (
                              <span>Desk {seat.desk_number}</span>
                            )}
                          </div>
                          <div className="text-[10.5px] font-bold leading-tight break-words">
                            {String(seat.student_name ?? '').trim() || '—'}
                          </div>
                          <div className="text-[9.5px] font-medium mt-0.5">
                            {classLbl}
                            {seat.roll_number != null && String(seat.roll_number).trim() !== '' ? ` · Roll #${seat.roll_number}` : ''}
                          </div>
                          {String(seat.admission_number ?? '').trim() && (
                            <div className="text-[8.5px] font-mono opacity-80 mt-0.5 break-words">
                              {seat.admission_number}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Preview Signature Footer */}
                <div className="pt-5 grid grid-cols-3 gap-6 text-center text-[10px] text-slate-600">
                  <div>
                    <div className="border-b border-slate-400 h-6 mb-1" />
                    <span className="font-semibold">Invigilator Name &amp; Signature</span>
                  </div>
                  <div>
                    <div className="border-b border-slate-400 h-6 mb-1" />
                    <span className="font-semibold">Examination Controller</span>
                  </div>
                  <div>
                    <div className="border-b border-slate-400 h-6 mb-1" />
                    <span className="font-semibold">Principal / Institute Seal</span>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
