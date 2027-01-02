/**
 * Pure, zero-dependency HTML print layout builder and iframe print runner
 * for Examination Assigned Seats (A4 portrait Register Table & Visual Desk Grid).
 *
 * Security invariants:
 * - Every dynamic text field is HTML-escaped.
 * - Optional logo URLs are restricted to https:, http:, or relative / paths.
 * - Brand colors are restricted to valid CSS hex values.
 * - Generated HTML contains zero inline <script> elements.
 * - Only seating-relevant fields are rendered (no emails, phones, addresses, or fee data).
 */

export interface PrintableSeatRecord {
  id?: string;
  exam_id?: string;
  room_id?: string | null;
  room_number?: string | null;
  room_name?: string | null;
  building?: string | null;
  floor?: string | null;
  room_capacity?: number | string | null;
  seat_label?: string | null;
  desk_number?: number | string | null;
  row_number?: number | string | null;
  col_number?: number | string | null;
  student_name?: string | null;
  roll_number?: string | number | null;
  admission_number?: string | null;
  class_grade?: string | null;
  section?: string | null;
  exam_date?: string | null;
}

export interface PrintableExamRoom {
  id?: string;
  room_number?: string | null;
  name?: string | null;
  building?: string | null;
  floor?: string | null;
  capacity?: number | string | null;
  col_count?: number | string | null;
  row_count?: number | string | null;
  students_per_bench?: number | string | null;
}

export interface PrintableExamInfo {
  id?: string;
  title?: string | null;
  exam_type?: string | null;
  phase?: string | null;
  academic_year?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  status?: string | null;
}

export interface PrintableInstitutionInfo {
  name?: string | null;
  app_display_name?: string | null;
  logo_url?: string | null;
  primary_color?: string | null;
  location?: string | null;
  city?: string | null;
  state?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  current_academic_year?: string | null;
}

export type SeatingPrintLayout = 'table' | 'grid';
export type SeatingPrintScope = 'current_room' | 'all_rooms';

export interface AssignedSeatsPrintOptions {
  institution?: PrintableInstitutionInfo | null;
  exam?: PrintableExamInfo | null;
  seats: PrintableSeatRecord[];
  rooms?: PrintableExamRoom[];
  layout?: SeatingPrintLayout;
  filterSummary?: string | null;
  generatedAt?: Date;
}

export interface GroupedHallSeats {
  roomNumber: string;
  roomName: string;
  building: string;
  floor: string;
  capacity: number | null;
  colCount: number;
  seats: PrintableSeatRecord[];
  classCounts: Array<{ label: string; count: number }>;
}

const DEFAULT_BRAND_COLOR = '#185adb';
const CLASS_ACCENT_COLORS = [
  { bg: '#eff6ff', border: '#bfdbfe', text: '#1e3a8a' },
  { bg: '#ecfdf5', border: '#a7f3d0', text: '#065f46' },
  { bg: '#f5f3ff', border: '#ddd6fe', text: '#4c1d95' },
  { bg: '#fffbeb', border: '#fde68a', text: '#78350f' },
  { bg: '#fff1f2', border: '#fecdd3', text: '#881337' },
  { bg: '#f0f9ff', border: '#bae6fd', text: '#0c4a6e' },
];

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeLogoUrl(raw: unknown): string | null {
  const value = String(raw ?? '').trim();
  if (!value) return null;
  if (value.startsWith('/') && !value.startsWith('//')) {
    return value;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeBrandColor(raw: unknown): string {
  const value = String(raw ?? '').trim();
  if (/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value)) {
    return value;
  }
  return DEFAULT_BRAND_COLOR;
}

export function formatPrintDate(raw: unknown): string {
  const value = String(raw ?? '').trim();
  if (!value) return '';
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const date = isoMatch
    ? new Date(Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3])))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: isoMatch ? 'UTC' : 'Asia/Kolkata',
  });
}

function compareNatural(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

function getSeatClassLabel(seat: PrintableSeatRecord): string {
  const grade = String(seat.class_grade ?? '').trim();
  const section = String(seat.section ?? '').trim();
  if (grade && section) return `${grade}-${section}`;
  return grade || section || '—';
}

function getSeatDisplayLabel(seat: PrintableSeatRecord): string {
  const explicit = String(seat.seat_label ?? '').trim();
  if (explicit) return explicit;
  const desk = seat.desk_number != null && String(seat.desk_number).trim() !== '' ? String(seat.desk_number).trim() : '';
  return desk ? `D${desk}` : '—';
}

function parsePositiveInt(raw: unknown): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.floor(n);
}

/**
 * Filter seating records for the selected exam, hall scope, class, and search term.
 */
export function filterPrintableSeats(params: {
  seats: PrintableSeatRecord[];
  examId?: string | null;
  scope: SeatingPrintScope;
  roomNumber?: string | null;
  applyFilters: boolean;
  classFilter?: string;
  searchQuery?: string;
}): PrintableSeatRecord[] {
  const {
    seats,
    examId,
    scope,
    roomNumber,
    applyFilters,
    classFilter = 'All',
    searchQuery = '',
  } = params;

  const trimmedRoom = String(roomNumber ?? '').trim();
  const trimmedSearch = searchQuery.trim().toLowerCase();

  return seats.filter((seat) => {
    if (examId && seat.exam_id && seat.exam_id !== examId) {
      return false;
    }
    if (scope === 'current_room' && trimmedRoom) {
      const seatRoom = String(seat.room_number ?? '').trim() || 'General';
      if (seatRoom !== trimmedRoom) return false;
    }
    if (applyFilters) {
      if (classFilter && classFilter !== 'All' && getSeatClassLabel(seat) !== classFilter) {
        return false;
      }
      if (trimmedSearch) {
        const haystack = [
          seat.student_name,
          seat.roll_number,
          seat.admission_number,
          seat.seat_label,
          seat.desk_number != null ? `D${seat.desk_number}` : '',
          seat.class_grade,
          seat.section,
        ]
          .map((v) => String(v ?? '').toLowerCase())
          .join(' ');
        if (!haystack.includes(trimmedSearch)) return false;
      }
    }
    return true;
  });
}

/**
 * Group seating records by room_number in natural order and sort seats by desk/row/col/seat/roll.
 */
export function groupSeatsByHall(
  seats: PrintableSeatRecord[],
  rooms: PrintableExamRoom[] = []
): GroupedHallSeats[] {
  const roomMeta = new Map<string, PrintableExamRoom>();
  for (const room of rooms) {
    const num = String(room.room_number ?? '').trim();
    if (num) roomMeta.set(num, room);
  }

  const buckets = new Map<string, PrintableSeatRecord[]>();
  for (const seat of seats) {
    const key = String(seat.room_number ?? '').trim() || 'General';
    const existing = buckets.get(key);
    if (existing) existing.push(seat);
    else buckets.set(key, [seat]);
  }

  const sortedRoomKeys = Array.from(buckets.keys()).sort(compareNatural);

  return sortedRoomKeys.map((roomNumber) => {
    const meta = roomMeta.get(roomNumber);
    const hallSeats = [...(buckets.get(roomNumber) ?? [])].sort((a, b) => {
      const deskA = Number(a.desk_number);
      const deskB = Number(b.desk_number);
      if (Number.isFinite(deskA) && Number.isFinite(deskB) && deskA !== deskB) {
        return deskA - deskB;
      }
      const rowA = Number(a.row_number);
      const rowB = Number(b.row_number);
      if (Number.isFinite(rowA) && Number.isFinite(rowB) && rowA !== rowB) {
        return rowA - rowB;
      }
      const colA = Number(a.col_number);
      const colB = Number(b.col_number);
      if (Number.isFinite(colA) && Number.isFinite(colB) && colA !== colB) {
        return colA - colB;
      }
      const labelCmp = compareNatural(getSeatDisplayLabel(a), getSeatDisplayLabel(b));
      if (labelCmp !== 0) return labelCmp;
      return compareNatural(String(a.roll_number ?? ''), String(b.roll_number ?? ''));
    });

    const firstSeat = hallSeats[0];
    const rawCols = parsePositiveInt(meta?.col_count);
    const colCount = Math.min(Math.max(rawCols ?? 4, 2), 6);
    const capacity = parsePositiveInt(meta?.capacity ?? firstSeat?.room_capacity);

    const classCountMap = new Map<string, number>();
    for (const s of hallSeats) {
      const lbl = getSeatClassLabel(s);
      classCountMap.set(lbl, (classCountMap.get(lbl) ?? 0) + 1);
    }
    const classCounts = Array.from(classCountMap.entries())
      .sort(([a], [b]) => compareNatural(a, b))
      .map(([label, count]) => ({ label, count }));

    return {
      roomNumber,
      roomName: String(meta?.name ?? firstSeat?.room_name ?? '').trim(),
      building: String(meta?.building ?? firstSeat?.building ?? '').trim(),
      floor: String(meta?.floor ?? firstSeat?.floor ?? '').trim(),
      capacity,
      colCount,
      seats: hallSeats,
      classCounts,
    };
  });
}

export function shouldUseLandscapeForSeatingPrint(
  halls: GroupedHallSeats[],
  layout: SeatingPrintLayout
): boolean {
  return layout === 'grid' && halls.some((h) => h.colCount >= 5);
}

function buildInstitutionAddress(institution?: PrintableInstitutionInfo | null): string {
  if (!institution) return '';
  const parts = [institution.location, institution.city, institution.state]
    .map((p) => String(p ?? '').trim())
    .filter(Boolean);
  return Array.from(new Set(parts)).join(', ');
}

function buildExamDateRange(exam?: PrintableExamInfo | null): string {
  const start = formatPrintDate(exam?.start_date);
  const end = formatPrintDate(exam?.end_date);
  if (start && end && start !== end) return `${start} – ${end}`;
  return start || end || '';
}

function renderHallTableHtml(hall: GroupedHallSeats): string {
  const rowsHtml = hall.seats
    .map((seat, idx) => {
      const seatLabel = getSeatDisplayLabel(seat);
      const desk = seat.desk_number != null && String(seat.desk_number).trim() !== '' ? String(seat.desk_number).trim() : '—';
      const roll = seat.roll_number != null && String(seat.roll_number).trim() !== '' ? String(seat.roll_number).trim() : '—';
      const code = String(seat.admission_number ?? '').trim() || '—';
      const name = String(seat.student_name ?? '').trim() || '—';
      const classLabel = getSeatClassLabel(seat);

      return `<tr>
        <td class="col-idx">${idx + 1}</td>
        <td class="col-seat mono">${escapeHtml(seatLabel)}</td>
        <td class="col-desk mono">${escapeHtml(desk)}</td>
        <td class="col-roll mono">${escapeHtml(roll)}</td>
        <td class="col-code mono">${escapeHtml(code)}</td>
        <td class="col-name">${escapeHtml(name)}</td>
        <td class="col-class">${escapeHtml(classLabel)}</td>
        <td class="col-sign"></td>
      </tr>`;
    })
    .join('');

  return `<table class="seat-table">
    <thead>
      <tr>
        <th class="col-idx">#</th>
        <th class="col-seat">Seat</th>
        <th class="col-desk">Desk</th>
        <th class="col-roll">Roll #</th>
        <th class="col-code">Student Code</th>
        <th class="col-name">Student Name</th>
        <th class="col-class">Class / Sec</th>
        <th class="col-sign">Signature / Attendance</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>`;
}

function renderHallGridHtml(hall: GroupedHallSeats): string {
  const classOrder = hall.classCounts.map((c) => c.label);
  const cardsHtml = hall.seats
    .map((seat) => {
      const classLabel = getSeatClassLabel(seat);
      const idx = classOrder.indexOf(classLabel);
      const palette = CLASS_ACCENT_COLORS[(idx >= 0 ? idx : 0) % CLASS_ACCENT_COLORS.length];
      const seatLabel = getSeatDisplayLabel(seat);
      const desk = seat.desk_number != null && String(seat.desk_number).trim() !== '' ? `Desk ${seat.desk_number}` : '';
      const roll = seat.roll_number != null && String(seat.roll_number).trim() !== '' ? `Roll #${seat.roll_number}` : '';
      const code = String(seat.admission_number ?? '').trim();
      const name = String(seat.student_name ?? '').trim() || '—';

      return `<div class="desk-card" style="background:${palette.bg};border-color:${palette.border};color:${palette.text};">
        <div class="desk-top">
          <span class="desk-seat">${escapeHtml(seatLabel)}</span>
          ${desk ? `<span class="desk-num">${escapeHtml(desk)}</span>` : ''}
        </div>
        <div class="desk-name">${escapeHtml(name)}</div>
        <div class="desk-meta">${escapeHtml(classLabel)}${roll ? ` · ${escapeHtml(roll)}` : ''}</div>
        ${code ? `<div class="desk-code">${escapeHtml(code)}</div>` : ''}
      </div>`;
    })
    .join('');

  return `<div class="desk-grid" style="grid-template-columns: repeat(${hall.colCount}, minmax(0, 1fr));">
    ${cardsHtml}
  </div>`;
}

/**
 * Generates a standalone, XSS-safe, A4-paginated HTML document for printing Assigned Exam Seats.
 */
export function buildAssignedSeatsPrintHtml(options: AssignedSeatsPrintOptions): string {
  const {
    institution,
    exam,
    seats,
    rooms = [],
    layout = 'table',
    filterSummary = null,
    generatedAt = new Date(),
  } = options;

  const halls = groupSeatsByHall(seats, rooms);
  const landscape = shouldUseLandscapeForSeatingPrint(halls, layout);
  const brandColor = sanitizeBrandColor(institution?.primary_color);
  const logoUrl = sanitizeLogoUrl(institution?.logo_url);
  const instName =
    String(institution?.name ?? '').trim() ||
    String(institution?.app_display_name ?? '').trim() ||
    'Institution';
  const instAddress = buildInstitutionAddress(institution);
  const instContact = [institution?.contact_phone, institution?.contact_email]
    .map((v) => String(v ?? '').trim())
    .filter(Boolean)
    .join(' · ');
  const academicYear =
    String(exam?.academic_year ?? '').trim() ||
    String(institution?.current_academic_year ?? '').trim();
  const examTitle = String(exam?.title ?? '').trim() || 'Examination Seating Plan';
  const examPhase = String(exam?.phase ?? exam?.exam_type ?? '').trim();
  const examDates = buildExamDateRange(exam);
  const generatedLabel = generatedAt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });

  const documentTitle = `${examTitle} - Assigned Seating Plan`;
  const totalSeats = seats.length;

  const renderHeaderHtml = (hall: GroupedHallSeats | null, hallIndex: number) => {
    const hallLocationParts = hall
      ? [hall.building, hall.floor].filter(Boolean).join(' · ')
      : '';
    const hallChipHtml = hall
      ? hall.classCounts
          .map(
            (cc) =>
              `<span class="class-chip">${escapeHtml(cc.label)}: <strong>${cc.count}</strong></span>`
          )
          .join('')
      : '';

    return `<header class="doc-header">
      <div class="brand-row">
        <div class="brand-left">
          ${logoUrl ? `<img class="brand-logo" src="${escapeHtml(logoUrl)}" alt="${escapeHtml(instName)} logo" />` : ''}
          <div>
            <div class="inst-name">${escapeHtml(instName)}</div>
            ${instAddress ? `<div class="inst-sub">${escapeHtml(instAddress)}</div>` : ''}
            ${instContact ? `<div class="inst-sub">${escapeHtml(instContact)}</div>` : ''}
          </div>
        </div>
        <div class="doc-badge-wrap">
          <div class="doc-title-tag">EXAMINATION SEATING PLAN</div>
          ${academicYear ? `<div class="inst-sub">Academic Year: <strong>${escapeHtml(academicYear)}</strong></div>` : ''}
          <div class="inst-sub">Generated: ${escapeHtml(generatedLabel)}</div>
        </div>
      </div>

      <div class="exam-bar">
        <div class="exam-meta-grid">
          <div class="meta-item">
            <span class="meta-label">Examination</span>
            <span class="meta-value">${escapeHtml(examTitle)}</span>
          </div>
          ${
            examPhase
              ? `<div class="meta-item">
                  <span class="meta-label">Term / Phase</span>
                  <span class="meta-value">${escapeHtml(examPhase)}</span>
                </div>`
              : ''
          }
          ${
            examDates
              ? `<div class="meta-item">
                  <span class="meta-label">Exam Dates</span>
                  <span class="meta-value">${escapeHtml(examDates)}</span>
                </div>`
              : ''
          }
          <div class="meta-item">
            <span class="meta-label">Scope</span>
            <span class="meta-value">${
              halls.length === 1 && hall
                ? `Hall ${escapeHtml(hall.roomNumber)} (${hall.seats.length} seats)`
                : `${halls.length} Hall${halls.length === 1 ? '' : 's'} · ${totalSeats} Total Seats`
            }</span>
          </div>
        </div>
        ${filterSummary ? `<div class="filter-note">Applied filter: ${escapeHtml(filterSummary)}</div>` : ''}
      </div>

      ${
        hall
          ? `<div class="hall-banner">
              <div class="hall-banner-main">
                <div class="hall-title">
                  Hall ${escapeHtml(hall.roomNumber)}${hall.roomName ? ` — ${escapeHtml(hall.roomName)}` : ''}
                </div>
                ${hallLocationParts ? `<div class="hall-sub">${escapeHtml(hallLocationParts)}</div>` : ''}
              </div>
              <div class="hall-stats">
                <span>Allocated: <strong>${hall.seats.length}</strong>${hall.capacity ? ` / ${hall.capacity}` : ''}</span>
                ${halls.length > 1 ? `<span class="hall-page-tag">Hall ${hallIndex + 1} of ${halls.length}</span>` : ''}
              </div>
              ${hallChipHtml ? `<div class="class-chips">${hallChipHtml}</div>` : ''}
            </div>`
          : ''
      }
    </header>`;
  };

  const renderFooterHtml = (hall: GroupedHallSeats | null) => `<footer class="doc-footer">
    <div class="sign-grid">
      <div class="sign-box">
        <div class="sign-line"></div>
        <div class="sign-label">Invigilator Name &amp; Signature</div>
      </div>
      <div class="sign-box">
        <div class="sign-line"></div>
        <div class="sign-label">Examination Controller</div>
      </div>
      <div class="sign-box">
        <div class="sign-line"></div>
        <div class="sign-label">Principal / Institute Seal</div>
      </div>
    </div>
    <div class="footer-meta">
      <span>${escapeHtml(instName)} · Official Examination Seating Record</span>
      <span>${
        hall
          ? `Hall ${escapeHtml(hall.roomNumber)} Total: ${hall.seats.length} student${hall.seats.length === 1 ? '' : 's'}`
          : `Total: ${totalSeats} student${totalSeats === 1 ? '' : 's'}`
      }</span>
    </div>
  </footer>`;

  const bodySections =
    halls.length === 0
      ? `<section class="hall-section">
          ${renderHeaderHtml(null, 0)}
          <div class="empty-state">No assigned seating records match the selected examination, hall, and filters.</div>
          ${renderFooterHtml(null)}
        </section>`
      : halls
          .map(
            (hall, idx) => `<section class="hall-section${idx > 0 ? ' page-break' : ''}">
              ${renderHeaderHtml(hall, idx)}
              ${layout === 'grid' ? renderHallGridHtml(hall) : renderHallTableHtml(hall)}
              ${renderFooterHtml(hall)}
            </section>`
          )
          .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(documentTitle)}</title>
  <style>
    @page {
      size: A4 ${landscape ? 'landscape' : 'portrait'};
      margin: 12mm 11mm 13mm 11mm;
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      font-size: 10px;
      line-height: 1.35;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .hall-section {
      width: 100%;
    }
    .page-break {
      page-break-before: always;
      break-before: page;
    }
    .doc-header {
      margin-bottom: 7px;
    }
    .brand-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      border-bottom: 2px solid ${brandColor};
      padding-bottom: 6px;
      margin-bottom: 6px;
    }
    .brand-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .brand-logo {
      width: 36px;
      height: 36px;
      object-fit: contain;
      border-radius: 6px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      flex-shrink: 0;
    }
    .inst-name {
      font-size: 14.5px;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.01em;
      overflow-wrap: anywhere;
    }
    .inst-sub {
      font-size: 8.5px;
      color: #475569;
      margin-top: 1px;
    }
    .doc-badge-wrap {
      text-align: right;
      flex-shrink: 0;
    }
    .doc-title-tag {
      display: inline-block;
      background: ${brandColor};
      color: #ffffff;
      font-size: 8.5px;
      font-weight: 700;
      letter-spacing: 0.06em;
      padding: 2.5px 8px;
      border-radius: 4px;
      margin-bottom: 2px;
    }
    .exam-bar {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 5.5px 9px;
      margin-bottom: 6px;
    }
    .exam-meta-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 16px;
    }
    .meta-item {
      display: flex;
      flex-direction: column;
      min-width: 110px;
    }
    .meta-label {
      font-size: 7.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #64748b;
    }
    .meta-value {
      font-size: 10px;
      font-weight: 700;
      color: #0f172a;
      margin-top: 1px;
      overflow-wrap: anywhere;
    }
    .filter-note {
      margin-top: 4px;
      padding-top: 3px;
      border-top: 1px dashed #cbd5e1;
      font-size: 8.5px;
      color: #334155;
      font-weight: 600;
    }
    .hall-banner {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 4px 12px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-left: 4px solid ${brandColor};
      border-radius: 4px;
      padding: 5px 9px;
    }
    .hall-title {
      font-size: 11.5px;
      font-weight: 800;
      color: #0f172a;
    }
    .hall-sub {
      font-size: 8.5px;
      color: #475569;
    }
    .hall-stats {
      font-size: 9px;
      color: #1e293b;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .hall-page-tag {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 999px;
      padding: 1px 7px;
      font-size: 8px;
      font-weight: 700;
      color: #334155;
    }
    .class-chips {
      width: 100%;
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      padding-top: 3px;
      border-top: 1px solid #e2e8f0;
    }
    .class-chip {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      padding: 1px 6px;
      font-size: 8px;
      color: #334155;
    }
    .seat-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      margin-top: 4px;
    }
    .seat-table thead {
      display: table-header-group;
    }
    .seat-table tr {
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .seat-table th {
      background: #f8fafc;
      border: 1px solid #94a3b8;
      padding: 4px 5px;
      text-align: left;
      font-size: 8px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #334155;
    }
    .seat-table td {
      border: 1px solid #cbd5e1;
      padding: 3.5px 5px;
      vertical-align: middle;
      font-size: 9px;
      line-height: 1.25;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .seat-table tbody tr:nth-child(even) td {
      background: #f8fafc;
    }
    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 8.5px;
    }
    .col-idx { width: 5%; text-align: center; }
    .col-seat { width: 10%; font-weight: 700; }
    .col-desk { width: 7%; text-align: center; }
    .col-roll { width: 9%; text-align: center; }
    .col-code { width: 13%; }
    .col-name { width: 24%; font-weight: 600; }
    .col-class { width: 12%; }
    .col-sign { width: 20%; }
    .desk-grid {
      display: grid;
      gap: 7px;
      margin-top: 8px;
    }
    .desk-card {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 6px 7px;
      text-align: center;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .desk-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 8px;
      opacity: 0.85;
      border-bottom: 1px dashed currentColor;
      padding-bottom: 2px;
      margin-bottom: 4px;
    }
    .desk-seat { font-weight: 700; }
    .desk-name {
      font-size: 9.5px;
      font-weight: 700;
      line-height: 1.25;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .desk-meta {
      font-size: 8.5px;
      font-weight: 600;
      margin-top: 2px;
    }
    .desk-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 7.5px;
      opacity: 0.8;
      margin-top: 1px;
      overflow-wrap: anywhere;
    }
    .empty-state {
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
      padding: 28px 16px;
      text-align: center;
      color: #64748b;
      font-size: 11px;
      margin-top: 12px;
    }
    .doc-footer {
      margin-top: 14px;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .sign-grid {
      display: flex;
      justify-content: space-between;
      gap: 24px;
      margin-bottom: 8px;
    }
    .sign-box {
      flex: 1;
      text-align: center;
    }
    .sign-line {
      border-bottom: 1px solid #475569;
      height: 18px;
      margin-bottom: 3px;
    }
    .sign-label {
      font-size: 8.5px;
      font-weight: 600;
      color: #475569;
    }
    .footer-meta {
      display: flex;
      justify-content: space-between;
      border-top: 1px solid #e2e8f0;
      padding-top: 4px;
      font-size: 8px;
      color: #64748b;
    }
    @media print {
      .seat-table th {
        background: #f1f5f9 !important;
      }
      .seat-table tbody tr:nth-child(even) td {
        background: #f8fafc !important;
      }
    }
  </style>
</head>
<body>
  ${bodySections}
</body>
</html>`;
}

function waitForIframeImages(doc: Document, timeoutMs = 1500): Promise<void> {
  const images = Array.from(doc.querySelectorAll('img')).filter((img) => !img.complete);
  if (images.length === 0) return Promise.resolve();

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = window.setTimeout(finish, timeoutMs);
    let remaining = images.length;
    const onDone = () => {
      remaining -= 1;
      if (remaining <= 0) {
        window.clearTimeout(timer);
        finish();
      }
    };
    images.forEach((img) => {
      img.addEventListener('load', onDone, { once: true });
      img.addEventListener('error', onDone, { once: true });
    });
  });
}

/**
 * Prints the dedicated assigned-seating HTML inside an isolated zero-size iframe
 * so the dashboard shell, sidebar, nav, and buttons never appear in print output.
 */
export async function printAssignedSeatsDocument(options: AssignedSeatsPrintOptions): Promise<void> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    throw new Error('Printing is only available in a browser environment.');
  }

  const html = buildAssignedSeatsPrintHtml(options);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.setAttribute('title', 'Assigned Seats Print Frame');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = win?.document;
  if (!win || !doc) {
    iframe.remove();
    throw new Error('Unable to initialize print frame.');
  }

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    window.setTimeout(() => {
      iframe.remove();
    }, 300);
  };

  doc.open();
  doc.write(html);
  doc.close();

  await waitForIframeImages(doc);

  win.addEventListener('afterprint', cleanup, { once: true });
  window.setTimeout(cleanup, 60_000);

  win.focus();
  win.print();
}
