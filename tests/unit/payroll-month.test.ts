import test from 'node:test';
import assert from 'node:assert/strict';
import { getPayrollMonth } from '@/lib/payroll-month';

test('payroll periods preserve month names across numeric and legacy representations', () => {
  for (const value of ['January', 'JANUARY', '01', 1]) {
    assert.deepEqual(getPayrollMonth(value), { number: 1, name: 'January' });
  }
  for (const value of ['', 0, 13, '2026-12', '1.5']) assert.equal(getPayrollMonth(value), null);
});
