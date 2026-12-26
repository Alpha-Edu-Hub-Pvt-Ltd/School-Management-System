/**
 * Campus Login ID utilities:
 * Format: <registration_number>@<school_nickname>
 * Fallback when institution.nickname is not set: first 3 alphanumeric letters of institution.name.
 */

export function normalizeCampusTag(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 32);
}

export function resolveCampusNickname(inst?: {
  nickname?: string | null;
  name?: string | null;
} | null): string {
  const custom = normalizeCampusTag(inst?.nickname);
  if (custom) return custom;

  const fromName = String(inst?.name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 3);

  return fromName || 'sch';
}

export function buildCampusLoginId(
  regCode: string,
  inst?: { nickname?: string | null; name?: string | null } | null
): string {
  const cleanCode = String(regCode || '')
    .trim()
    .replace(/\s+/g, '')
    .toLowerCase();
  const tag = resolveCampusNickname(inst);
  return cleanCode ? `${cleanCode}@${tag}` : '';
}

export interface ParsedLoginIdentifier {
  isCampusId: boolean;
  regCode: string;
  campusTag: string | null;
}

/**
 * Distinguishes real emails (e.g. user@gmail.com, domain contains '.')
 * from Campus Login IDs (e.g. 26101@tea, FAC-2026-001@alpha, domain has NO '.').
 */
export function parseCampusLoginIdentifier(identifier: string): ParsedLoginIdentifier {
  const trimmed = String(identifier || '').trim().toLowerCase();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0) {
    return { isCampusId: false, regCode: trimmed, campusTag: null };
  }

  const localPart = trimmed.slice(0, atIdx).trim();
  const domainPart = trimmed.slice(atIdx + 1).trim();

  if (!domainPart || domainPart.includes('.')) {
    return { isCampusId: false, regCode: trimmed, campusTag: null };
  }

  return {
    isCampusId: true,
    regCode: localPart,
    campusTag: normalizeCampusTag(domainPart),
  };
}
