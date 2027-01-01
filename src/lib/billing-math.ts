const toPaise = (amount: number) => Math.round((amount + Number.EPSILON) * 100);

export const roundCurrency = (amount: number) => toPaise(amount) / 100;

export function calculateSaasTotals(monthlyGross: number, discountMultiplier = 1) {
  return {
    monthlyTotal: roundCurrency(monthlyGross * discountMultiplier),
    annualTotal: roundCurrency(monthlyGross * 12 * discountMultiplier),
  };
}

/** Splits a GST-inclusive (18%) total so that the parts always add up to it. */
export function splitInclusiveGst(total: number) {
  const totalPaise = toPaise(total);
  const taxablePaise = Math.round(totalPaise / 1.18);
  const gstPaise = totalPaise - taxablePaise;
  const cgstPaise = Math.round(gstPaise / 2);

  return {
    taxableAmount: taxablePaise / 100,
    totalGst: gstPaise / 100,
    cgst: cgstPaise / 100,
    sgst: (gstPaise - cgstPaise) / 100,
  };
}

export const formatINR = (amount: number) =>
  amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
