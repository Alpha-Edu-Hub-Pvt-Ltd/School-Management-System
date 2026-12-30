import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { parseSpreadsheetWorkbook } from '@/lib/excel';
import { detectSheetHeaders, normalizeHeaderText } from '@/lib/import/header-detector';
import {
  analyzeMappingState,
  applyManualColumnMapping,
  autoMapColumns,
} from '@/lib/import/column-mapper';
import { normalizeDateValue, normalizePhoneValue, isValidPhoneFormat, splitCombinedClassAndSection } from '@/lib/import/coercion';
import { transformAndValidateDataset } from '@/lib/import/engine';
import {
  STUDENT_ALL_KNOWN_ALIASES,
  STUDENT_IMPORT_SCHEMA,
} from '@/lib/import/student-config';
import {
  STAFF_ALL_KNOWN_ALIASES,
  STAFF_IMPORT_SCHEMA,
} from '@/lib/import/staff-config';
import type { ImportModuleSchema } from '@/lib/import/types';

function buildMergedHeaderXlsx(): Uint8Array {
  const sharedStringsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="15" uniqueCount="15">` +
    `<si><t>ALPHA PUBLIC SCHOOL - ADMISSIONS 2026</t></si>` + // 0
    `<si><t>Admission No</t></si>` + // 1
    `<si><t>Name of Student</t></si>` + // 2
    `<si><t>Class Name</t></si>` + // 3
    `<si><t>Guardian Details</t></si>` + // 4
    `<si><t>DOB</t></si>` + // 5
    `<si><t>Name</t></si>` + // 6
    `<si><t>Guardian Mobile</t></si>` + // 7
    `<si><t>Email</t></si>` + // 8
    `<si><t>Student Email</t></si>` + // 9
    `<si><t>Aarav Sharma</t></si>` + // 10
    `<si><t>Class 10 - A</t></si>` + // 11
    `<si><t>Rajesh Sharma</t></si>` + // 12
    `<si><t>aarav@school.in</t></si>` + // 13
    `<si><t>rajesh@parent.in</t></si>` + // 14
    `</sst>`;

  // Styles: cellXf index 0 = General, cellXf index 1 = numFmtId 14 (built-in Excel date)
  const stylesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>` +
    `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
    `<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/></cellXfs>` +
    `</styleSheet>`;

  // Row 1: merged school banner A1:H1
  // Row 2: blank (omitted)
  // Row 3: A3:A4 Admission No (vertical merge), B3:B4 Name of Student (vertical merge),
  //        F3:H3 Guardian Details (horizontal merge), D3 Student Email, E3 DOB
  // Row 4: C4 Class Name, D4 Student Email, E4 DOB, F4 Name, G4 Guardian Mobile, H4 Email
  // Row 5: student record with Excel serial DOB 41005 -> 2012-04-06
  const sheet1Xml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetData>` +
    `<row r="1"><c r="A1" t="s"><v>0</v></c></row>` +
    `<row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3" t="s"><v>2</v></c><c r="F3" t="s"><v>4</v></c></row>` +
    `<row r="4"><c r="C4" t="s"><v>3</v></c><c r="D4" t="s"><v>9</v></c><c r="E4" t="s"><v>5</v></c><c r="F4" t="s"><v>6</v></c><c r="G4" t="s"><v>7</v></c><c r="H4" t="s"><v>8</v></c></row>` +
    `<row r="5"><c r="A5" t="inlineStr"><is><t>ADM-2601</t></is></c><c r="B5" t="s"><v>10</v></c><c r="C5" t="s"><v>11</v></c><c r="D5" t="s"><v>13</v></c><c r="E5" s="1"><v>41005</v></c><c r="F5" t="s"><v>12</v></c><c r="G5" t="n"><v>9876543210</v></c><c r="H5" t="s"><v>14</v></c></row>` +
    `<row r="6"><c r="A6" t="inlineStr"><is><t>ADM-2601</t></is></c><c r="B6" t="inlineStr"><is><t>Duplicate Code Student</t></is></c><c r="C6" t="inlineStr"><is><t>10</t></is></c><c r="D6" t="inlineStr"><is><t>bad-email</t></is></c><c r="E6" t="inlineStr"><is><t>15/08/2012</t></is></c><c r="F6" t="inlineStr"><is><t>Anita Rao</t></is></c><c r="G6" t="inlineStr"><is><t>9811122233.0</t></is></c></row>` +
    `</sheetData>` +
    `<mergeCells count="4">` +
    `<mergeCell ref="A1:H1"/>` +
    `<mergeCell ref="A3:A4"/>` +
    `<mergeCell ref="B3:B4"/>` +
    `<mergeCell ref="F3:H3"/>` +
    `</mergeCells>` +
    `</worksheet>`;

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets><sheet name="Admissions Roster" sheetId="1" r:id="rId1"/></sheets>` +
    `</workbook>`;

  const workbookRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
    `</Relationships>`;

  return zipSync({
    'xl/workbook.xml': strToU8(workbookXml),
    'xl/_rels/workbook.xml.rels': strToU8(workbookRelsXml),
    'xl/sharedStrings.xml': strToU8(sharedStringsXml),
    'xl/styles.xml': strToU8(stylesXml),
    'xl/worksheets/sheet1.xml': strToU8(sheet1Xml),
  });
}

test('Smart header detector parses merged, multi-row headers, blank leading rows, and Excel date serials', async () => {
  const xlsx = buildMergedHeaderXlsx();
  const workbook = await parseSpreadsheetWorkbook(xlsx, 'school_roster.xlsx');

  assert.equal(workbook.activeSheet.name, 'Admissions Roster');
  assert.equal(workbook.activeSheet.merges.length, 4);
  // Sparse row preservation keeps Row 5 (index 4) aligned with Excel serial date converted
  assert.equal(workbook.activeSheet.grid[4][4], '2012-04-06');

  const detection = detectSheetHeaders(
    {
      sheetName: workbook.activeSheet.name,
      grid: workbook.activeSheet.grid,
      merges: workbook.activeSheet.merges,
    },
    STUDENT_ALL_KNOWN_ALIASES
  );

  assert.equal(detection.headerRowIndex, 3);
  assert.equal(detection.headerRowCount, 2);
  assert.equal(detection.dataStartRowIndex, 4);
  assert.equal(detection.columns.length, 8);
  assert.equal(detection.columns[0].displayLabel, 'Admission No');
  assert.equal(detection.columns[1].displayLabel, 'Name of Student');
  assert.equal(detection.columns[5].displayLabel, 'Guardian Details > Name');
  assert.equal(detection.columns[7].displayLabel, 'Guardian Details > Email');
});

test('Auto-mapper maps merged hierarchical headers accurately and dataset validator detects errors & duplicates', async () => {
  const xlsx = buildMergedHeaderXlsx();
  const workbook = await parseSpreadsheetWorkbook(xlsx, 'school_roster.xlsx');
  const detection = detectSheetHeaders(
    {
      sheetName: workbook.activeSheet.name,
      grid: workbook.activeSheet.grid,
      merges: workbook.activeSheet.merges,
    },
    STUDENT_ALL_KNOWN_ALIASES
  );

  const mappings = autoMapColumns(detection.columns, STUDENT_IMPORT_SCHEMA);
  const byHeader = new Map(mappings.map((m) => [m.sourceHeader, m.targetField]));

  assert.equal(byHeader.get('Admission No'), 'student_code');
  assert.equal(byHeader.get('Name of Student'), 'full_name');
  assert.equal(byHeader.get('Class Name'), 'class_grade');
  assert.equal(byHeader.get('Student Email'), 'student_email');
  assert.equal(byHeader.get('DOB'), 'dob');
  // Disambiguated via merged parent "Guardian Details"
  assert.equal(byHeader.get('Guardian Details > Name'), 'parent_name');
  assert.equal(byHeader.get('Guardian Details > Guardian Mobile'), 'parent_phone');
  assert.equal(byHeader.get('Guardian Details > Email'), 'parent_email');

  const analysis = analyzeMappingState(mappings, STUDENT_IMPORT_SCHEMA);
  assert.equal(analysis.conflicts.length, 0);
  assert.equal(analysis.missingRequiredFields.length, 0);
  assert.equal(analysis.isReadyToValidate, true);

  const dataset = transformAndValidateDataset(
    detection.expandedGrid,
    detection.dataStartRowIndex,
    mappings,
    STUDENT_IMPORT_SCHEMA
  );

  assert.equal(dataset.rows.length, 2);
  assert.equal(dataset.validRows.length, 1);
  assert.equal(dataset.errorRowCount, 1);
  assert.equal(dataset.duplicateInFileCount, 2);
  assert.equal(dataset.rows[0].record.dob, '2012-04-06');
  assert.equal(dataset.rows[0].record.parent_email, 'rajesh@parent.in');
  assert.equal(dataset.rows[1].record.dob, '2012-08-15');
  assert.equal(dataset.rows[1].record.parent_phone, '9811122233');
  assert.equal(
    dataset.rows[1].issues.some((i) => i.code === 'INVALID_EMAIL'),
    true
  );
  assert.equal(
    dataset.rows[1].issues.some((i) => i.code === 'DUPLICATE_IN_FILE'),
    true
  );
});

test('Manual mapping supports conflict detection, ignoring columns, and required-field verification', () => {
  const columns = [
    {
      colIndex: 0,
      rawParts: ['Student Name'],
      displayLabel: 'Student Name',
      leafHeader: 'Student Name',
      normalizedLabel: 'student name',
      normalizedLeaf: 'student name',
      sampleValues: ['Aarav'],
      isMergedHeader: false,
    },
    {
      colIndex: 1,
      rawParts: ['Alternate Name'],
      displayLabel: 'Alternate Name',
      leafHeader: 'Alternate Name',
      normalizedLabel: 'alternate name',
      normalizedLeaf: 'alternate name',
      sampleValues: ['Aarav S'],
      isMergedHeader: false,
    },
  ];

  let mappings = autoMapColumns(columns, STUDENT_IMPORT_SCHEMA);
  // Create a conflict by mapping Alternate Name -> full_name as well
  mappings = applyManualColumnMapping(mappings, 1, 'full_name');
  const conflictAnalysis = analyzeMappingState(mappings, STUDENT_IMPORT_SCHEMA);
  assert.equal(conflictAnalysis.conflicts.length, 1);
  assert.equal(conflictAnalysis.conflicts[0].targetField, 'full_name');
  assert.equal(conflictAnalysis.isReadyToValidate, false);
  // student_email, parent_name, parent_phone are missing
  assert.equal(conflictAnalysis.missingRequiredFields.length, 3);

  // Ignore duplicate column cleanly
  mappings = applyManualColumnMapping(mappings, 1, null);
  const afterIgnore = analyzeMappingState(mappings, STUDENT_IMPORT_SCHEMA);
  assert.equal(afterIgnore.conflicts.length, 0);
});

test('Header normalization blocks prototype pollution keys and coercion helpers handle school formats', () => {
  assert.equal(normalizeHeaderText('__proto__'), '');
  assert.equal(normalizeHeaderText('constructor'), '');
  assert.equal(normalizeHeaderText('prototype'), '');
  assert.equal(normalizeHeaderText('  Pupil_Name* '), 'pupil name');

  assert.deepEqual(splitCombinedClassAndSection('Class 10 - B'), {
    classGrade: 'Class 10',
    section: 'B',
  });
  assert.deepEqual(splitCombinedClassAndSection('9-A'), {
    classGrade: '9',
    section: 'A',
  });
  assert.equal(normalizePhoneValue('9876543210.0'), '9876543210');
  assert.equal(isValidPhoneFormat('+91 9822222202'), true);
  assert.equal(isValidPhoneFormat('not-a-phone'), false);
  assert.equal(isValidPhoneFormat('123'), false);
  assert.equal(normalizeDateValue('29/02/2012').isoDate, '2012-02-29');
  assert.equal(normalizeDateValue('31/02/2012').valid, false);
});

test('Validator splits combined class_grade values cleanly and detects invalid phone & over-limit truncation', async () => {
  const csv = Buffer.from(
    [
      '"Student Name","Student Email","Class Name","Parent Name","Guardian Mobile"',
      '"Riya Sen","riya@school.in","10-A","Amit Sen","9876543210"',
      '"Dev Roy","dev@school.in","Class 9 (B)","Bina Roy","abc"',
      '"Tina Rao","tina@school.in","Class 10 - A","Kiran Rao","9876543219"',
    ].join('\n'),
    'utf8'
  );
  const wb = await parseSpreadsheetWorkbook(csv, 'edge.csv');
  const detection = detectSheetHeaders(
    { sheetName: wb.activeSheet.name, grid: wb.activeSheet.grid, merges: wb.activeSheet.merges },
    STUDENT_ALL_KNOWN_ALIASES
  );
  const mappings = autoMapColumns(detection.columns, STUDENT_IMPORT_SCHEMA);
  const limitedSchema = { ...STUDENT_IMPORT_SCHEMA, maxRows: 2 };
  const dataset = transformAndValidateDataset(
    detection.expandedGrid,
    detection.dataStartRowIndex,
    mappings,
    limitedSchema
  );

  assert.equal(dataset.rows.length, 2);
  assert.equal(dataset.truncatedRowCount, 1);
  assert.equal(dataset.rows[0].record.class_grade, '10');
  assert.equal(dataset.rows[0].record.section, 'A');
  assert.equal(dataset.rows[1].isValid, false);
  assert.equal(
    dataset.rows[1].issues.some((i) => i.code === 'INVALID_PHONE' && i.severity === 'error'),
    true
  );
});

test('Universal mapping engine supports arbitrary future module schemas without engine changes', async () => {
  type AttendanceFieldKey = 'student_code' | 'date' | 'status';
  interface AttendanceImportRow {
    student_code: string;
    date: string | null;
    status: string;
  }

  const attendanceSchema: ImportModuleSchema<AttendanceFieldKey, AttendanceImportRow> = {
    moduleId: 'attendance',
    moduleLabel: 'Attendance Register Import',
    maxRows: 500,
    fields: [
      {
        key: 'student_code',
        label: 'Admission No',
        required: true,
        category: 'Student',
        dataType: 'string',
        synonyms: ['Reg No', 'Admission No', 'Student ID'],
      },
      {
        key: 'date',
        label: 'Attendance Date',
        required: true,
        category: 'Attendance',
        dataType: 'date',
        synonyms: ['Date', 'Marked Date'],
      },
      {
        key: 'status',
        label: 'Status',
        required: true,
        category: 'Attendance',
        dataType: 'enum',
        synonyms: ['Attendance Status', 'Present/Absent'],
      },
    ],
    requiredFields: [
      { fieldKey: 'student_code', label: 'Admission No' },
      { fieldKey: 'date', label: 'Attendance Date' },
      { fieldKey: 'status', label: 'Status' },
    ],
    validateRow: (mapped) => {
      const code = String(mapped.student_code ?? '').trim();
      const dt = normalizeDateValue(mapped.date ?? '');
      const status = String(mapped.status ?? '').trim().toUpperCase();
      return {
        record: { student_code: code, date: dt.isoDate, status },
        issues:
          !code || !dt.isoDate || !status
            ? [{ severity: 'error', code: 'MISSING', message: 'Missing attendance field' }]
            : [],
      };
    },
  };

  const csv = Buffer.from(
    'Note: March Attendance\n\n"Reg No","Marked Date","Present/Absent"\n"26101","14/03/2026","PRESENT"',
    'utf8'
  );
  const wb = await parseSpreadsheetWorkbook(csv, 'attendance.csv');
  const detected = detectSheetHeaders(
    {
      sheetName: wb.activeSheet.name,
      grid: wb.activeSheet.grid,
      merges: wb.activeSheet.merges,
    },
    ['Reg No', 'Marked Date', 'Present/Absent']
  );

  const mappings = autoMapColumns(detected.columns, attendanceSchema);
  const analysis = analyzeMappingState(mappings, attendanceSchema);
  assert.equal(analysis.isReadyToValidate, true);

  const validated = transformAndValidateDataset(
    detected.expandedGrid,
    detected.dataStartRowIndex,
    mappings,
    attendanceSchema
  );
  assert.equal(validated.validRows.length, 1);
  assert.deepEqual(validated.validRows[0].record, {
    student_code: '26101',
    date: '2026-03-14',
    status: 'PRESENT',
  });
});

test('Staff Smart Importer detects merged/multi-row headers, maps synonyms, and keeps ambiguous headers unmapped', async () => {
  const bytes = zipSync({
    '[Content_Types].xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`
    ),
    '_rels/.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
    ),
    'xl/workbook.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Faculty" sheetId="1" r:id="rId1"/></sheets></workbook>`
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`
    ),
    'xl/worksheets/sheet1.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>` +
        `<row r="2"><c r="A2" t="inlineStr"><is><t>ALPHA CAMPUS STAFF ROSTER</t></is></c></row>` +
        `<row r="3"><c r="A3" t="inlineStr"><is><t>Employee Details</t></is></c><c r="D3" t="inlineStr"><is><t>Employment</t></is></c><c r="H3" t="inlineStr"><is><t>Misc</t></is></c></row>` +
        `<row r="4"><c r="A4" t="inlineStr"><is><t>Name</t></is></c><c r="B4" t="inlineStr"><is><t>Official Email</t></is></c><c r="C4" t="inlineStr"><is><t>Contact Number</t></is></c><c r="D4" t="inlineStr"><is><t>Designation</t></is></c><c r="E4" t="inlineStr"><is><t>Division</t></is></c><c r="F4" t="inlineStr"><is><t>Basic Pay</t></is></c><c r="G4" t="inlineStr"><is><t>DOJ</t></is></c><c r="H4" t="inlineStr"><is><t>ID</t></is></c></row>` +
        `<row r="5"><c r="A5" t="inlineStr"><is><t>Ravi Kumar</t></is></c><c r="B5" t="inlineStr"><is><t>ravi@school.in</t></is></c><c r="C5" t="inlineStr"><is><t>9876543210</t></is></c><c r="D5" t="inlineStr"><is><t>Senior Lecturer</t></is></c><c r="E5" t="inlineStr"><is><t>Physics</t></is></c><c r="F5" t="n"><v>60000</v></c><c r="G5" t="inlineStr"><is><t>15/06/2021</t></is></c><c r="H5" t="inlineStr"><is><t>ROW-1</t></is></c></row>` +
      `</sheetData><mergeCells count="3"><mergeCell ref="A2:H2"/><mergeCell ref="A3:C3"/><mergeCell ref="D3:G3"/></mergeCells></worksheet>`
    ),
  });

  const wb = await parseSpreadsheetWorkbook(bytes, 'staff-merged.xlsx');
  const detection = detectSheetHeaders(
    { sheetName: wb.activeSheet.name, grid: wb.activeSheet.grid, merges: wb.activeSheet.merges },
    STAFF_ALL_KNOWN_ALIASES
  );

  assert.equal(detection.headerRowIndex, 3);
  assert.equal(detection.headerRowCount, 2);

  const mappings = autoMapColumns(detection.columns, STAFF_IMPORT_SCHEMA);
  const byTarget = new Map(mappings.map((m) => [m.targetField, m.colIndex]));
  assert.equal(byTarget.get('full_name'), 0);
  assert.equal(byTarget.get('email'), 1);
  assert.equal(byTarget.get('phone'), 2);
  assert.equal(byTarget.get('designation'), 3);
  assert.equal(byTarget.get('department'), 4);
  assert.equal(byTarget.get('monthly_salary'), 5);
  assert.equal(byTarget.get('date_joined'), 6);
  // Ambiguous "ID" header remains unmapped for manual confirmation
  assert.equal(mappings[7].targetField, null);

  const dataset = transformAndValidateDataset(
    detection.expandedGrid,
    detection.dataStartRowIndex,
    mappings,
    STAFF_IMPORT_SCHEMA
  );
  assert.equal(dataset.validRows.length, 1);
  assert.equal(dataset.validRows[0].record.full_name, 'Ravi Kumar');
  assert.equal(dataset.validRows[0].record.department, 'Physics');
  assert.equal(dataset.validRows[0].record.monthly_salary, 60000);
  assert.equal(dataset.validRows[0].record.date_joined, '2021-06-15');
});

test('Staff Smart Importer validates salary, dates, portal_role, catalog labels, duplicates, and manual conflicts', async () => {
  const csv = Buffer.from(
    '"Employee Name","Work Email","Contact Number","Employee ID","Monthly Salary","DOB","Joining Date","Department","Job Title","Portal Role"\n' +
      '"Valid Teacher","valid@school.in","9876543210","STF-01","45000","1990-05-10","2022-06-01","Science","PGT Physics","TEACHER"\n' +
      '"Bad Dates & Salary","badmail","abc","STF-01","-100","2020-05-10","2019-01-01","12345","999","SUPER_ADMIN"\n',
    'utf8'
  );
  const wb = await parseSpreadsheetWorkbook(csv, 'staff-validate.csv');
  const detected = detectSheetHeaders(
    { sheetName: wb.activeSheet.name, grid: wb.activeSheet.grid, merges: wb.activeSheet.merges },
    STAFF_ALL_KNOWN_ALIASES
  );
  const mappings = autoMapColumns(detected.columns, STAFF_IMPORT_SCHEMA);
  assert.equal(analyzeMappingState(mappings, STAFF_IMPORT_SCHEMA).isReadyToValidate, true);

  // Manual conflict check & resolution
  const conflicted = applyManualColumnMapping(mappings, 3, 'full_name');
  const conflictAnalysis = analyzeMappingState(conflicted, STAFF_IMPORT_SCHEMA);
  assert.equal(conflictAnalysis.conflicts.length, 1);
  assert.equal(conflictAnalysis.isReadyToValidate, false);

  const dataset = transformAndValidateDataset(
    detected.expandedGrid,
    detected.dataStartRowIndex,
    mappings,
    STAFF_IMPORT_SCHEMA
  );
  assert.equal(dataset.rows.length, 2);
  assert.equal(dataset.rows[0].isValid, true);
  assert.equal(dataset.rows[1].isValid, false);
  assert.equal(dataset.duplicateInFileCount, 2);
  assert.equal(dataset.rows[1].isDuplicateInFile, true);

  const codes = new Set(dataset.rows[1].issues.map((i) => i.code));
  assert.equal(codes.has('INVALID_EMAIL'), true);
  assert.equal(codes.has('INVALID_PHONE'), true);
  assert.equal(codes.has('NEGATIVE_NUMBER'), true);
  assert.equal(codes.has('INVALID_DATE'), true);
  assert.equal(codes.has('INVALID_DEPARTMENT'), true);
  assert.equal(codes.has('INVALID_DESIGNATION'), true);
  assert.equal(codes.has('INVALID_PORTAL_ROLE'), true);
});
