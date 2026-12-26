import type { RoleType } from '@/types';

export type StaffPortalRole = 'TEACHER' | 'FINANCE' | 'ADMISSIONS' | 'EXAM_CONTROLLER' | 'OPERATIONS' | 'DRIVER';

export interface PortalRoleTheme {
  id: StaffPortalRole;
  actorRole: 'faculty' | 'finance' | 'admissions' | 'exam_controller' | 'operations' | 'driver';
  staffTypeLabel: string;
  portalLabel: string;
  badgeText: string;
  defaultPath: string;
  accentHex: string;
  accentHoverHex: string;
  sidebarBgClass: string;
  sidebarBorderClass: string;
  sectionTitleClass: string;
  activeNavClass: string;
  iconClass: string;
  iconHoverClass: string;
  badgeClass: string;
  pillBgClass: string;
  pillTextClass: string;
  pillBorderClass: string;
  emailBadgeBg: string;
  emailBadgeBorder: string;
  emailDefaultDesignation: string;
  emailDefaultDepartment: string;
  responsibilitiesSummary: string;
}

export const STAFF_PORTAL_ROLE_CONFIG: Record<StaffPortalRole, PortalRoleTheme> = {
  TEACHER: {
    id: 'TEACHER',
    actorRole: 'faculty',
    staffTypeLabel: 'Teacher',
    portalLabel: 'Faculty Portal',
    badgeText: 'Faculty Account',
    defaultPath: '/new-teacher',
    accentHex: '#059669',
    accentHoverHex: '#047857',
    sidebarBgClass: 'bg-[#F3FBF7]',
    sidebarBorderClass: 'border-emerald-100/90',
    sectionTitleClass: 'text-emerald-800',
    activeNavClass: 'bg-[#059669] text-white shadow-xs shadow-emerald-500/20 font-bold',
    iconClass: 'text-emerald-600',
    iconHoverClass: 'group-hover:text-emerald-700',
    badgeClass: 'bg-emerald-100 text-[#059669] border border-emerald-200/70',
    pillBgClass: 'bg-emerald-50',
    pillTextClass: 'text-emerald-700',
    pillBorderClass: 'border-emerald-200/80',
    emailBadgeBg: '#ecfdf5',
    emailBadgeBorder: '#a7f3d0',
    emailDefaultDesignation: 'Faculty Member',
    emailDefaultDepartment: 'Academic Instruction',
    responsibilitiesSummary: 'Assigned classes, attendance register, lesson delivery, homework, and subject marks.',
  },
  FINANCE: {
    id: 'FINANCE',
    actorRole: 'finance',
    staffTypeLabel: 'Finance Officer',
    portalLabel: 'Finance Portal',
    badgeText: 'Finance Desk',
    defaultPath: '/finance',
    accentHex: '#0f766e',
    accentHoverHex: '#115e59',
    sidebarBgClass: 'bg-[#F2FBF9]',
    sidebarBorderClass: 'border-teal-100/90',
    sectionTitleClass: 'text-teal-800',
    activeNavClass: 'bg-[#0f766e] text-white shadow-xs shadow-teal-500/20 font-bold',
    iconClass: 'text-teal-600',
    iconHoverClass: 'group-hover:text-teal-700',
    badgeClass: 'bg-teal-100 text-[#0f766e] border border-teal-200/70',
    pillBgClass: 'bg-teal-50',
    pillTextClass: 'text-teal-700',
    pillBorderClass: 'border-teal-200/80',
    emailBadgeBg: '#f0fdfa',
    emailBadgeBorder: '#99f6e4',
    emailDefaultDesignation: 'Finance Officer',
    emailDefaultDepartment: 'Accounts & Billing',
    responsibilitiesSummary: 'Fee collection, counter receipts, concessions & waivers, campus expenses, payroll, and billing reports.',
  },
  ADMISSIONS: {
    id: 'ADMISSIONS',
    actorRole: 'admissions',
    staffTypeLabel: 'Admissions Officer',
    portalLabel: 'Admissions Portal',
    badgeText: 'Admissions Desk',
    defaultPath: '/admissions',
    accentHex: '#4f46e5',
    accentHoverHex: '#4338ca',
    sidebarBgClass: 'bg-[#F5F6FF]',
    sidebarBorderClass: 'border-indigo-100/90',
    sectionTitleClass: 'text-indigo-800',
    activeNavClass: 'bg-[#4f46e5] text-white shadow-xs shadow-indigo-500/20 font-bold',
    iconClass: 'text-indigo-600',
    iconHoverClass: 'group-hover:text-indigo-700',
    badgeClass: 'bg-indigo-100 text-[#4f46e5] border border-indigo-200/70',
    pillBgClass: 'bg-indigo-50',
    pillTextClass: 'text-indigo-700',
    pillBorderClass: 'border-indigo-200/80',
    emailBadgeBg: '#eef2ff',
    emailBadgeBorder: '#c7d2fe',
    emailDefaultDesignation: 'Admissions Officer',
    emailDefaultDepartment: 'Admissions & Enrolment',
    responsibilitiesSummary: 'Enquiry pipeline, applicant counseling, document verification, class seat availability, and student enrolment.',
  },
  EXAM_CONTROLLER: {
    id: 'EXAM_CONTROLLER',
    actorRole: 'exam_controller',
    staffTypeLabel: 'Exam Controller',
    portalLabel: 'Examination Control Portal',
    badgeText: 'Exam Controller',
    defaultPath: '/exam-controller',
    accentHex: '#b45309',
    accentHoverHex: '#92400e',
    sidebarBgClass: 'bg-[#FDF9F2]',
    sidebarBorderClass: 'border-amber-100/90',
    sectionTitleClass: 'text-amber-900',
    activeNavClass: 'bg-[#b45309] text-white shadow-xs shadow-amber-500/20 font-bold',
    iconClass: 'text-amber-700',
    iconHoverClass: 'group-hover:text-amber-800',
    badgeClass: 'bg-amber-100 text-[#b45309] border border-amber-200/70',
    pillBgClass: 'bg-amber-50',
    pillTextClass: 'text-amber-800',
    pillBorderClass: 'border-amber-200/80',
    emailBadgeBg: '#fffbeb',
    emailBadgeBorder: '#fde68a',
    emailDefaultDesignation: 'Controller of Examinations',
    emailDefaultDepartment: 'Examination Cell',
    responsibilitiesSummary: 'Exam schedules, hall tickets & seating plans, invigilation duties, marks moderation, and result publication.',
  },
  OPERATIONS: {
    id: 'OPERATIONS',
    actorRole: 'operations',
    staffTypeLabel: 'Operations Officer',
    portalLabel: 'Operations & Campus Desk',
    badgeText: 'Operations Desk',
    defaultPath: '/operations',
    accentHex: '#0284c7',
    accentHoverHex: '#0369a1',
    sidebarBgClass: 'bg-[#F0F9FF]',
    sidebarBorderClass: 'border-cyan-100/90',
    sectionTitleClass: 'text-cyan-900',
    activeNavClass: 'bg-[#0284c7] text-white shadow-xs shadow-cyan-500/20 font-bold',
    iconClass: 'text-cyan-700',
    iconHoverClass: 'group-hover:text-cyan-800',
    badgeClass: 'bg-cyan-100 text-[#0284c7] border border-cyan-200/70',
    pillBgClass: 'bg-cyan-50',
    pillTextClass: 'text-cyan-800',
    pillBorderClass: 'border-cyan-200/80',
    emailBadgeBg: '#ecfeff',
    emailBadgeBorder: '#a5f3fc',
    emailDefaultDesignation: 'Operations Officer',
    emailDefaultDepartment: 'Transport, Library & Campus Ops',
    responsibilitiesSummary: 'Campus transportation & fleet checkpoints, library & facility operations, notices, and facility grievances.',
  },
  DRIVER: {
    id: 'DRIVER',
    actorRole: 'driver',
    staffTypeLabel: 'Driver / Conductor',
    portalLabel: 'Transport Driver Portal',
    badgeText: 'Transport Staff',
    defaultPath: '/login',
    accentHex: '#CA8A04',
    accentHoverHex: '#A16207',
    sidebarBgClass: 'bg-[#FEFCE8]',
    sidebarBorderClass: 'border-yellow-200/90',
    sectionTitleClass: 'text-yellow-900',
    activeNavClass: 'bg-[#CA8A04] text-white shadow-xs shadow-yellow-500/20 font-bold',
    iconClass: 'text-yellow-700',
    iconHoverClass: 'group-hover:text-yellow-800',
    badgeClass: 'bg-yellow-100 text-[#CA8A04] border border-yellow-300/70',
    pillBgClass: 'bg-yellow-50',
    pillTextClass: 'text-yellow-800',
    pillBorderClass: 'border-yellow-200/80',
    emailBadgeBg: '#fefce8',
    emailBadgeBorder: '#fde047',
    emailDefaultDesignation: 'Bus Driver / Conductor',
    emailDefaultDepartment: 'Transport',
    responsibilitiesSummary: 'Live bus selection, trip start/end, checkpoint updates, and emergency SOS reporting.',
  },
};

export const ADMIN_ONBOARDABLE_STAFF_ROLES: PortalRoleTheme[] = Object.values(
  STAFF_PORTAL_ROLE_CONFIG
).filter((cfg) => cfg.id !== 'DRIVER');

export function normalizeStaffPortalRole(raw?: unknown, staffType?: unknown, designation?: unknown): StaffPortalRole {
  const val = String(raw || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (val === 'FINANCE' || val === 'ACCOUNTANT' || val === 'ACCOUNTS') return 'FINANCE';
  if (val === 'ADMISSIONS' || val === 'ADMISSION') return 'ADMISSIONS';
  if (val === 'EXAM_CONTROLLER' || val === 'EXAM' || val === 'EXAMINATION') return 'EXAM_CONTROLLER';
  if (val === 'OPERATIONS' || val === 'CAMPUS_OPS' || val === 'LIBRARIAN') return 'OPERATIONS';
  if (val === 'DRIVER' || val === 'CONDUCTOR' || val === 'TRANSPORT') return 'DRIVER';
  if (val === 'TEACHER' || val === 'FACULTY') return 'TEACHER';

  const typeHint = String(staffType || '').trim().toLowerCase();
  const desigHint = String(designation || '').trim().toLowerCase();
  if (typeHint.includes('finance') || typeHint.includes('account') || desigHint.includes('accountant') || desigHint.includes('finance') || desigHint.includes('bursar')) {
    return 'FINANCE';
  }
  if (typeHint.includes('admission') || desigHint.includes('admission')) {
    return 'ADMISSIONS';
  }
  if (typeHint.includes('exam') || desigHint.includes('exam controller') || desigHint.includes('controller of exam')) {
    return 'EXAM_CONTROLLER';
  }
  if (typeHint.includes('operation') || typeHint.includes('librar') || desigHint.includes('operation') || desigHint.includes('librar')) {
    return 'OPERATIONS';
  }
  if (typeHint.includes('driver') || typeHint.includes('conductor') || typeHint.includes('transport') || desigHint.includes('driver') || desigHint.includes('conductor')) {
    return 'DRIVER';
  }
  return 'TEACHER';
}

export function portalRoleToJwtRole(portalRole: StaffPortalRole): RoleType {
  switch (portalRole) {
    case 'FINANCE':
      return 'FINANCE';
    case 'ADMISSIONS':
      return 'ADMISSIONS';
    case 'EXAM_CONTROLLER':
      return 'EXAM_CONTROLLER';
    case 'OPERATIONS':
      return 'OPERATIONS';
    case 'DRIVER':
      return 'DRIVER';
    case 'TEACHER':
    default:
      return 'TEACHER';
  }
}

export function getPortalHomePathForRole(role?: string | null): string {
  switch (String(role || '').toUpperCase()) {
    case 'SUPER_ADMIN':
      return '/new-superadmin';
    case 'ADMIN':
    case 'INSTITUTION_ADMIN':
      return '/institution';
    case 'FINANCE':
    case 'ACCOUNTANT':
      return '/finance';
    case 'ADMISSIONS':
      return '/admissions';
    case 'EXAM_CONTROLLER':
      return '/exam-controller';
    case 'OPERATIONS':
      return '/operations';
    case 'TEACHER':
    case 'FACULTY':
      return '/new-teacher';
    case 'STUDENT':
    case 'PARENT':
      return '/login?studentApp=1';
    default:
      return '/login';
  }
}
