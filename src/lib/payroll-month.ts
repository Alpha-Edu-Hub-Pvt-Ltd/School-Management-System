const months = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

export function getPayrollMonth(value: unknown) {
  const input = String(value ?? '').trim();
  const number = /^\d{1,2}$/.test(input)
    ? Number(input)
    : months.findIndex((month) => month.toLowerCase() === input.toLowerCase()) + 1;
  return number >= 1 && number <= months.length ? { number, name: months[number - 1] } : null;
}
