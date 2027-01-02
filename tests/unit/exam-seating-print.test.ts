import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildAssignedSeatsPrintHtml,
  escapeHtml,
  filterPrintableSeats,
  groupSeatsByHall,
  sanitizeBrandColor,
  sanitizeLogoUrl,
  shouldUseLandscapeForSeatingPrint,
  type PrintableSeatRecord,
} from '@/lib/examSeatingPrint';

const SAMPLE_ROOMS = [
  { id: 'r1', room_number: '101', name: 'Physics Hall', building: 'Science Block', floor: 'Floor 1', capacity: 40, col_count: 4 },
  { id: 'r2', room_number: '102', name: 'Main Auditorium', building: 'Admin Block', floor: 'Ground', capacity: 60, col_count: 5 },
  { id: 'r10', room_number: '110', name: 'Math Wing', building: 'North Wing', floor: 'Floor 2', capacity: 36, col_count: 3 },
];

test('filterPrintableSeats matches selected exam, hall scope, class filter, and search query', () => {
  const seats: PrintableSeatRecord[] = [
    { id: '1', exam_id: 'e1', room_number: '101', student_name: 'Aarav Sharma', class_grade: 'Class 10', section: 'A', roll_number: '1', admission_number: 'ADM-001', desk_number: 1, seat_label: 'R1-C1' },
    { id: '2', exam_id: 'e1', room_number: '101', student_name: 'Priya Nair', class_grade: 'Class 9', section: 'B', roll_number: '2', admission_number: 'ADM-002', desk_number: 2, seat_label: 'R1-C2' },
    { id: '3', exam_id: 'e1', room_number: '102', student_name: 'Rohan Verma', class_grade: 'Class 10', section: 'A', roll_number: '3', admission_number: 'ADM-003', desk_number: 1, seat_label: 'R1-C1' },
    { id: '4', exam_id: 'e2', room_number: '101', student_name: 'Other Exam Student', class_grade: 'Class 10', section: 'A', roll_number: '4', admission_number: 'ADM-004', desk_number: 3, seat_label: 'R1-C3' },
  ];

  // Current hall without extra filters excludes other exam and other halls
  const hall101 = filterPrintableSeats({
    seats,
    examId: 'e1',
    scope: 'current_room',
    roomNumber: '101',
    applyFilters: false,
  });
  assert.deepEqual(hall101.map((s) => s.id), ['1', '2']);

  // All halls with class filter
  const class10All = filterPrintableSeats({
    seats,
    examId: 'e1',
    scope: 'all_rooms',
    applyFilters: true,
    classFilter: 'Class 10-A',
  });
  assert.deepEqual(class10All.map((s) => s.id), ['1', '3']);

  // Current hall with search filter matching student code
  const byCode = filterPrintableSeats({
    seats,
    examId: 'e1',
    scope: 'current_room',
    roomNumber: '101',
    applyFilters: true,
    searchQuery: 'adm-002',
  });
  assert.deepEqual(byCode.map((s) => s.id), ['2']);
});

test('groupSeatsByHall sorts rooms naturally, sorts desks accurately, and computes class counts', () => {
  const seats: PrintableSeatRecord[] = [
    { id: 's3', room_number: '110', desk_number: 2, student_name: 'C', class_grade: 'Class 10', section: 'B', roll_number: '2' },
    { id: 's1', room_number: '101', desk_number: 3, student_name: 'B', class_grade: 'Class 9', section: 'A', roll_number: '3' },
    { id: 's2', room_number: '101', desk_number: 1, student_name: 'A', class_grade: 'Class 10', section: 'A', roll_number: '1' },
    { id: 's4', room_number: '101', desk_number: 2, student_name: 'D', class_grade: 'Class 10', section: 'A', roll_number: '2' },
  ];

  const grouped = groupSeatsByHall(seats, SAMPLE_ROOMS);
  assert.deepEqual(grouped.map((g) => g.roomNumber), ['101', '110']);
  assert.deepEqual(grouped[0].seats.map((s) => s.id), ['s2', 's4', 's1']);
  assert.deepEqual(grouped[0].classCounts, [
    { label: 'Class 9-A', count: 1 },
    { label: 'Class 10-A', count: 2 },
  ]);
  assert.equal(grouped[0].capacity, 40);
  assert.equal(grouped[0].building, 'Science Block');
});

test('buildAssignedSeatsPrintHtml escapes malicious HTML/CSS, strips unsafe URLs, emits zero scripts, and omits sensitive PII', () => {
  assert.equal(escapeHtml(`<script>alert("x")</script>'&`), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&#39;&amp;');
  assert.equal(sanitizeLogoUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeLogoUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeLogoUrl('//evil.example/logo.png'), null);
  assert.equal(sanitizeLogoUrl('https://cdn.school.edu/logo.png'), 'https://cdn.school.edu/logo.png');
  assert.equal(sanitizeLogoUrl('/assets/logo.png'), '/assets/logo.png');
  assert.equal(sanitizeBrandColor('red; background:url(javascript:1)'), '#185adb');
  assert.equal(sanitizeBrandColor('#0f4c81'), '#0f4c81');

  const html = buildAssignedSeatsPrintHtml({
    institution: {
      name: '<img src=x onerror=alert(1)> Alpha Public School',
      logo_url: 'javascript:alert(1)',
      primary_color: 'blue;position:fixed',
      city: 'Bengaluru',
      state: 'Karnataka',
    },
    exam: {
      title: 'Midterm <script>evil()</script>',
      academic_year: '2026-27',
      start_date: '2026-10-12',
      end_date: '2026-10-20',
    },
    rooms: SAMPLE_ROOMS,
    seats: [
      {
        id: 'x1',
        room_number: '101',
        desk_number: 1,
        seat_label: 'R1-C1',
        roll_number: '101',
        admission_number: 'ADM"<b>1',
        student_name: 'Student <svg onload=alert(1)>',
        class_grade: 'Class 10',
        section: 'A',
        // Extra fields that might exist on a loose record must NEVER be rendered
        ...({ parent_phone: '9876543210', student_email: 'secret@student.test', fee_status: 'overdue' } as any),
      },
    ],
    layout: 'table',
    filterSummary: 'Class 10-A',
    generatedAt: new Date('2026-10-01T04:30:00Z'),
  });

  assert.doesNotMatch(html, /<script\b/i);
  assert.doesNotMatch(html, /<svg onload/i);
  assert.doesNotMatch(html, /<img class="brand-logo"/i);
  assert.doesNotMatch(html, /javascript:/i);
  assert.doesNotMatch(html, /position:fixed;?/i);
  assert.doesNotMatch(html, /9876543210|secret@student\.test|overdue/i);
  assert.match(html, /&lt;svg onload=alert\(1\)&gt;/);
  assert.match(html, /&lt;script&gt;evil\(\)&lt;\/script&gt;/);
  assert.match(html, /Applied filter: Class 10-A/);
  assert.match(html, /size: A4 portrait;/);
  assert.match(html, /display: table-header-group;/);
});

test('buildAssignedSeatsPrintHtml supports large multi-hall lists with pagination and auto-switches wide desk grids to A4 landscape', () => {
  const largeSeats: PrintableSeatRecord[] = [];
  for (let h = 0; h < 3; h += 1) {
    const room = SAMPLE_ROOMS[h];
    for (let i = 1; i <= 52; i += 1) {
      largeSeats.push({
        id: `${room.room_number}-${i}`,
        exam_id: 'exam-final',
        room_number: room.room_number,
        desk_number: Math.ceil(i / 2),
        seat_label: `R${Math.ceil(i / 8)}-C${((i - 1) % 4) + 1}-S${((i - 1) % 2) + 1}`,
        roll_number: String(i),
        admission_number: `SCH2026-${room.room_number}-${String(i).padStart(3, '0')}`,
        student_name:
          i === 1
            ? 'Venkatanarasimharajuvaripeta Subramanyam Krishnamurthy'
            : `Student ${room.room_number}-${i}`,
        class_grade: i % 2 === 0 ? 'Class 10' : 'Class 9',
        section: i % 2 === 0 ? 'A' : 'B',
      });
    }
  }

  const tableHtml = buildAssignedSeatsPrintHtml({
    institution: { name: 'Alpha Edu Hub Academy', primary_color: '#185adb' },
    exam: { title: 'Annual Board Mock Examination', academic_year: '2026-27' },
    rooms: SAMPLE_ROOMS,
    seats: largeSeats,
    layout: 'table',
    generatedAt: new Date('2026-10-01T04:30:00Z'),
  });

  // 156 seats across 3 halls -> 2 explicit page breaks between halls
  assert.equal((tableHtml.match(/class="hall-section page-break"/g) ?? []).length, 2);
  assert.equal((tableHtml.match(/<tr>\s*<td class="col-idx">/g) ?? []).length, 156);
  assert.match(tableHtml, /Venkatanarasimharajuvaripeta Subramanyam Krishnamurthy/);
  assert.match(tableHtml, /size: A4 portrait;/);
  assert.match(tableHtml, /Hall 1 of 3/);
  assert.match(tableHtml, /Hall 3 of 3/);
  // No dashboard shell / buttons
  assert.doesNotMatch(tableHtml, /<aside|<nav|<button/i);

  const grouped = groupSeatsByHall(largeSeats, SAMPLE_ROOMS);
  assert.equal(shouldUseLandscapeForSeatingPrint(grouped, 'table'), false);
  assert.equal(shouldUseLandscapeForSeatingPrint(grouped, 'grid'), true);

  const gridHtml = buildAssignedSeatsPrintHtml({
    institution: { name: 'Alpha Edu Hub Academy', primary_color: '#185adb' },
    exam: { title: 'Annual Board Mock Examination', academic_year: '2026-27' },
    rooms: SAMPLE_ROOMS,
    seats: largeSeats.filter((s) => s.room_number === '102'),
    layout: 'grid',
    generatedAt: new Date('2026-10-01T04:30:00Z'),
  });
  assert.match(gridHtml, /size: A4 landscape;/);
  assert.match(gridHtml, /grid-template-columns: repeat\(5, minmax\(0, 1fr\)\);/);
  assert.equal((gridHtml.match(/class="desk-card"/g) ?? []).length, 52);
});

test('buildAssignedSeatsPrintHtml handles empty seats and missing optional metadata gracefully', () => {
  const html = buildAssignedSeatsPrintHtml({
    seats: [],
    layout: 'table',
  });
  assert.match(html, /No assigned seating records match the selected examination, hall, and filters\./);
  assert.match(html, /Examination Seating Plan/);
  assert.match(html, /Total: 0 students/);
});
