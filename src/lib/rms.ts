export type TicketCategory =
  | 'FEES'
  | 'EXAMS'
  | 'TRANSPORT'
  | 'ACADEMICS'
  | 'FACILITY'
  | 'SAFETY'
  | 'OTHER';

export type TicketPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export type TicketDepartmentRole =
  | 'HOMEROOM'
  | 'FINANCE'
  | 'EXAM_CONTROLLER'
  | 'TRANSPORT_MANAGER'
  | 'ADMIN';

export type TicketStatus =
  | 'OPEN'
  | 'IN_REVIEW'
  | 'AWAITING_USER'
  | 'FORWARDED'
  | 'RESOLVED'
  | 'CLOSED'
  | 'REOPENED';

export const ALLOWED_TICKET_DEPARTMENTS: readonly TicketDepartmentRole[] = [
  'HOMEROOM',
  'FINANCE',
  'EXAM_CONTROLLER',
  'TRANSPORT_MANAGER',
  'ADMIN',
];

export const ALLOWED_TICKET_STATUSES: readonly TicketStatus[] = [
  'OPEN',
  'IN_REVIEW',
  'AWAITING_USER',
  'FORWARDED',
  'RESOLVED',
  'CLOSED',
  'REOPENED',
];

export function normalizeTicketCategory(raw?: unknown): TicketCategory {
  const v = String(raw || 'OTHER').trim().toUpperCase();
  if (
    v === 'FEES' ||
    v === 'EXAMS' ||
    v === 'TRANSPORT' ||
    v === 'ACADEMICS' ||
    v === 'FACILITY' ||
    v === 'SAFETY' ||
    v === 'OTHER'
  ) {
    return v;
  }
  return 'OTHER';
}

export function normalizeTicketPriority(raw?: unknown): TicketPriority {
  const v = String(raw || 'NORMAL').trim().toUpperCase();
  if (v === 'LOW' || v === 'NORMAL' || v === 'HIGH' || v === 'URGENT') return v;
  return 'NORMAL';
}

/**
 * Resolves the respected authority department based on grievance category & anonymity:
 * - SAFETY or anonymous -> ADMIN (Principal only)
 * - FEES -> FINANCE
 * - EXAMS -> EXAM_CONTROLLER
 * - TRANSPORT -> TRANSPORT_MANAGER
 * - ACADEMICS / FACILITY / OTHER -> ADMIN
 */
export function resolveTargetDepartmentRole(
  category: TicketCategory,
  isAnonymous: boolean
): TicketDepartmentRole {
  if (isAnonymous || category === 'SAFETY') return 'ADMIN';
  switch (category) {
    case 'FEES':
      return 'FINANCE';
    case 'EXAMS':
      return 'EXAM_CONTROLLER';
    case 'TRANSPORT':
      return 'TRANSPORT_MANAGER';
    case 'ACADEMICS':
    case 'FACILITY':
    case 'OTHER':
    default:
      return 'ADMIN';
  }
}

export function computeSlaDueAt(priority: TicketPriority, from = new Date()): Date {
  const hours =
    priority === 'URGENT' ? 12 : priority === 'HIGH' ? 24 : priority === 'NORMAL' ? 48 : 72;
  return new Date(from.getTime() + hours * 60 * 60 * 1000);
}

export function departmentRoleLabel(role: string): string {
  switch (String(role || '').toUpperCase()) {
    case 'HOMEROOM':
      return 'Homeroom Teacher';
    case 'FINANCE':
      return 'Finance Department';
    case 'EXAM_CONTROLLER':
      return 'Examination Cell';
    case 'TRANSPORT_MANAGER':
      return 'Transport Desk';
    case 'ADMIN':
    default:
      return 'Principal / Admin';
  }
}
