import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateSaasTotals, splitInclusiveGst } from '@/lib/billing-math';

test('annual discount keeps paise', () => {
  assert.deepEqual(calculateSaasTotals(504, 0.85), { monthlyTotal: 428.4, annualTotal: 5140.8 });
});

test('decimal per-student rate with add-ons', () => {
  const gross = 33 * 12.75 + 99.5;
  assert.deepEqual(calculateSaasTotals(gross, 0.85), { monthlyTotal: 442.21, annualTotal: 5306.55 });
});

test('18% GST split adds back to the total', () => {
  assert.deepEqual(splitInclusiveGst(428.4), {
    taxableAmount: 363.05,
    totalGst: 65.35,
    cgst: 32.68,
    sgst: 32.67,
  });
});
