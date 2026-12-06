/**
 * Parses 12h ("09:00 AM") or 24h ("14:30") time strings into minutes since midnight.
 * Returns null if the string cannot be parsed.
 */
export function parseTimeToMinutes(raw?: string | null): number | null {
  if (!raw) return null;
  const trimmed = String(raw).trim().toUpperCase();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3];
  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

/**
 * Returns true if two time intervals [startA, endA) and [startB, endB) overlap.
 * Falls back to exact string comparison if either time fails to parse.
 */
export function timeRangesOverlap(
  startA?: string | null,
  endA?: string | null,
  startB?: string | null,
  endB?: string | null
): boolean {
  const sA = parseTimeToMinutes(startA);
  const eA = parseTimeToMinutes(endA);
  const sB = parseTimeToMinutes(startB);
  const eB = parseTimeToMinutes(endB);
  if (sA === null || eA === null || sB === null || eB === null) {
    return (startA || '') === (startB || '') && (endA || '') === (endB || '');
  }
  return sA < eB && sB < eA;
}
