import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import {
  createExcelWorkbookBuffer,
  createXlsxBytes,
  parseSpreadsheetRows,
  validateSpreadsheetBuffer,
} from '@/lib/excel';

test('fflate OOXML workbook write -> parse preserves headers, numbers, strings, and alignment', async () => {
  const buf = await createExcelWorkbookBuffer(
    'Students',
    [
      { header: 'Registration ID', key: 'Registration ID', width: 18 },
      { header: 'Full Name', key: 'Full Name', width: 24 },
      { header: 'Marks', key: 'Marks', width: 12 },
    ],
    [
      { 'Registration ID': 'STU-101', 'Full Name': 'Aarav Sharma <Section A> & Honors', Marks: 95 },
      { 'Registration ID': 'STU-102', 'Full Name': 'Diya Verma', Marks: 88 },
    ]
  );

  const validation = validateSpreadsheetBuffer(buf, 'students.xlsx');
  assert.equal(validation.valid, true);
  assert.equal(validation.isCsv, false);

  const parsed = await parseSpreadsheetRows(buf, 'students.xlsx');
  assert.equal(parsed.totalRows, 2);
  assert.equal(parsed.rows[0]['Registration ID'], 'STU-101');
  assert.equal(parsed.rows[0]['Full Name'], 'Aarav Sharma <Section A> & Honors');
  assert.equal(parsed.rows[0]['Marks'], '95');
  assert.equal(parsed.rows[1]['Full Name'], 'Diya Verma');
});

test('fflate CSV parser handles quoted fields, BOM, and blocks prototype pollution headers', async () => {
  const csv = Buffer.from('\uFEFF"Full Name",__proto__,"Notes"\n"Rohan, Jr.",polluted,"Line 1"', 'utf8');
  const parsed = await parseSpreadsheetRows(csv, 'roster.csv');
  assert.equal(parsed.totalRows, 1);
  assert.equal(parsed.rows[0]['Full Name'], 'Rohan, Jr.');
  assert.equal(parsed.rows[0]['Notes'], 'Line 1');
  assert.equal(Object.prototype.hasOwnProperty.call(parsed.rows[0], '__proto__'), false);
});

test('spreadsheet validation rejects executables, legacy .xls, fake magic bytes, and zip path traversal', async () => {
  assert.equal(validateSpreadsheetBuffer(Buffer.from('MZfakeexe'), 'payload.xlsx').valid, false);
  assert.equal(validateSpreadsheetBuffer(Buffer.from('notzipbytes'), 'fake.xlsx').valid, false);
  assert.equal(validateSpreadsheetBuffer(Buffer.from('anything'), 'legacy.xls').valid, false);

  const validMinimal = createXlsxBytes('S1', [{ header: 'A', key: 'A' }], [{ A: 'ok' }]);
  assert.ok(validMinimal.byteLength > 100);

  const traversalZip = zipSync({
    '../evil.txt': strToU8('bad'),
    'xl/worksheets/sheet1.xml': strToU8('<worksheet/>'),
  });
  await assert.rejects(
    () => parseSpreadsheetRows(traversalZip, 'traversal.xlsx'),
    /Unsafe path entry/
  );
});
