import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildCsv, escapeCsvCell } from '@/lib/csv';

describe('csv helper', () => {
  it('handles null, undefined, plain text, and numbers', () => {
    assert.equal(escapeCsvCell(null), '');
    assert.equal(escapeCsvCell(undefined), '');
    assert.equal(escapeCsvCell('Alpha School'), 'Alpha School');
    assert.equal(escapeCsvCell(12500), '12500');
    assert.equal(escapeCsvCell(-250), '-250');
  });

  it('quotes commas, double quotes, and newlines per RFC-4180', () => {
    assert.equal(escapeCsvCell('Delhi, India'), '"Delhi, India"');
    assert.equal(escapeCsvCell('St. "Mary" School'), '"St. ""Mary"" School"');
    assert.equal(escapeCsvCell('Line 1\nLine 2'), '"Line 1\nLine 2"');
  });

  it('neutralizes spreadsheet formula injection for string values', () => {
    assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
    assert.equal(escapeCsvCell('+cmd'), "'+cmd");
    assert.equal(escapeCsvCell('-1+1'), "'-1+1");
    assert.equal(escapeCsvCell('@evil'), "'@evil");
  });

  it('prepends UTF-8 BOM and joins rows with CRLF', () => {
    const result = buildCsv(
      ['Institution', 'Location', 'Monthly Fee (INR)'],
      [['St. "Mary", High', 'Mumbai, IN', 15000]]
    );
    assert.equal(
      result,
      '\uFEFFInstitution,Location,Monthly Fee (INR)\r\n"St. ""Mary"", High","Mumbai, IN",15000'
    );
  });
});
