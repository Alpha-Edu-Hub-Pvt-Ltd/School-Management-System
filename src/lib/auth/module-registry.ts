/**
 * Canonical Module & Feature Registry (Single Source of Truth)
 *
 * Legacy keys preserve backward compatibility with existing institutions
 * (`white_label` defaults false; other legacy keys default true when absent).
 * ALL new multi-department ERP module keys default to FALSE (fail-closed)
 * until explicitly enabled for an institution by a Super Admin.
 */

export type ModuleCategory =
  | 'platform'
  | 'academic'
  | 'finance'
  | 'hr'
  | 'operations'
  | 'portal'
  | 'mobile'
  | 'future';

export type ModulePhase = 'legacy' | 'P0' | 'P1' | 'P2';

export interface ModuleDefinition {
  readonly key: ModuleKey;
  readonly label: string;
  readonly description: string;
  readonly category: ModuleCategory;
  readonly phase: ModulePhase;
  /** Default enabled state when the key is absent from `institutions.features`. */
  readonly defaultEnabled: boolean;
  /** If true, missing keys or lookup errors must fail closed (return false). */
  readonly failClosed: boolean;
  /** Other module keys that should normally be enabled alongside this module. */
  readonly dependencies: readonly ModuleKey[];
  /** Primary web route prefix gated by this module (if any). */
  readonly routePrefixes: readonly string[];
}

export const LEGACY_FEATURE_KEYS = [
  'white_label',
  'online_fees',
  'ai_mcq',
  'study_materials',
  'leave_management',
  'biometric_lock',
] as const;

export const ERP_MODULE_KEYS = [
  // P0 Pilot Modules (fail-closed)
  'core_academics',
  'admissions',
  'finance',
  'examinations',
  'hr',
  'payroll',
  'attendance',
  'library',
  'smart_id',
  'student_web_portal',
  'principal_dashboard',
  'approval_workflows',
  // P2 Post-Pilot Modules (fail-closed)
  'transport',
  'hostel',
  'reception',
  'inventory',
] as const;

export const ALL_FEATURE_KEYS = [
  ...LEGACY_FEATURE_KEYS,
  ...ERP_MODULE_KEYS,
] as const;

export type LegacyFeatureKey = (typeof LEGACY_FEATURE_KEYS)[number];
export type ErpModuleKey = (typeof ERP_MODULE_KEYS)[number];
export type ModuleKey = (typeof ALL_FEATURE_KEYS)[number];

export const MODULE_REGISTRY: Record<ModuleKey, ModuleDefinition> = {
  // ── Existing Legacy Feature Flags (backward-compatible defaults) ────────────
  white_label: {
    key: 'white_label',
    label: 'White-Label Branding',
    description: 'Custom institution logo, display name, tagline, and theme colors on web and mobile.',
    category: 'platform',
    phase: 'legacy',
    defaultEnabled: false,
    failClosed: true,
    dependencies: [],
    routePrefixes: [],
  },
  online_fees: {
    key: 'online_fees',
    label: 'Online Fee Payment',
    description: 'Razorpay online tuition payment links and orders for students and fee counters.',
    category: 'finance',
    phase: 'legacy',
    defaultEnabled: true,
    failClosed: false,
    dependencies: [],
    routePrefixes: ['/api/student/fees/razorpay', '/api/institution/fees/razorpay'],
  },
  ai_mcq: {
    key: 'ai_mcq',
    label: 'AI MCQ Quiz Generator',
    description: 'Groq-powered MCQ question generation for teacher assignments.',
    category: 'academic',
    phase: 'legacy',
    defaultEnabled: true,
    failClosed: false,
    dependencies: [],
    routePrefixes: ['/api/teacher/assignments/generate-mcq'],
  },
  study_materials: {
    key: 'study_materials',
    label: 'Study Materials Library',
    description: 'Digital notes and study resource uploads for teachers and students.',
    category: 'academic',
    phase: 'legacy',
    defaultEnabled: true,
    failClosed: false,
    dependencies: [],
    routePrefixes: ['/api/teacher/materials'],
  },
  leave_management: {
    key: 'leave_management',
    label: 'Leave Applications',
    description: 'Staff and student leave submission and review workflows.',
    category: 'hr',
    phase: 'legacy',
    defaultEnabled: true,
    failClosed: false,
    dependencies: [],
    routePrefixes: ['/institution/leaves', '/api/institution/leaves', '/api/teacher/leave'],
  },
  biometric_lock: {
    key: 'biometric_lock',
    label: 'Biometric App Lock',
    description: 'Optional biometric device lock enforcement in the mobile app.',
    category: 'mobile',
    phase: 'legacy',
    defaultEnabled: true,
    failClosed: false,
    dependencies: [],
    routePrefixes: [],
  },

  // ── New Multi-Department ERP Modules (P0 Pilot — STRICTLY fail-closed) ──────
  core_academics: {
    key: 'core_academics',
    label: 'Academic Department',
    description: 'Classes, sections, subjects, academic year, timetable, calendar, and teacher allocation.',
    category: 'academic',
    phase: 'P0',
    defaultEnabled: false,
    failClosed: true,
    dependencies: [],
    routePrefixes: ['/institution/classes', '/institution/timetable', '/api/institution/classes', '/api/institution/subjects', '/api/institution/timetable', '/api/institution/academic-settings', '/api/institution/calendar'],
  },
  admissions: {
    key: 'admissions',
    label: 'Admission Department',
    description: 'Admission enquiries, applications, follow-ups, document verification, enrollment, and finance handoff.',
    category: 'operations',
    phase: 'P0',
    defaultEnabled: false,
    failClosed: true,
    dependencies: ['core_academics'],
    routePrefixes: ['/institution/admissions', '/api/institution/admissions'],
  },
  finance: {
    key: 'finance',
    label: 'Finance & Accounts',
    description: 'Fee structures, collection, instalments, discounts, scholarships, refund approvals, and receipts.',
    category: 'finance',
    phase: 'P0',
    defaultEnabled: false,
    failClosed: true,
    dependencies: [],
    routePrefixes: ['/institution/fees', '/api/institution/fees'],
  },
  examinations: {
    key: 'examinations',
    label: 'Examination Department',
    description: 'Exam scheduling, seating, hall tickets, invigilation duties, marks entry, grading, and result publication.',
    category: 'academic',
    phase: 'P0',
    defaultEnabled: false,
    failClosed: true,
    dependencies: ['core_academics'],
    routePrefixes: ['/institution/examinations', '/institution/results', '/api/institution/examinations', '/api/institution/results'],
  },
  hr: {
    key: 'hr',
    label: 'HR Management',
    description: 'Employee records, staff attendance, leave approvals, and duty management (separate from Payroll).',
    category: 'hr',
    phase: 'P0',
    defaultEnabled: false,
    failClosed: true,
    dependencies: [],
    routePrefixes: ['/institution/staff', '/institution/leaves', '/institution/duties', '/api/institution/staff', '/api/institution/leaves', '/api/institution/duties'],
  },
  payroll: {
    key: 'payroll',
    label: 'Payroll Processing',
    description: 'Salary structures, payroll runs, approval workflows, and payslip generation (separate from HR).',
    category: 'hr',
    phase: 'P0',
    defaultEnabled: false,
    failClosed: true,
    dependencies: ['hr'],
    routePrefixes: ['/institution/payroll', '/api/institution/payroll'],
  },
  attendance: {
    key: 'attendance',
    label: 'Attendance Department',
    description: 'Daily attendance, late arrivals, attendance corrections, leave integration, and absence notifications.',
    category: 'academic',
    phase: 'P0',
    defaultEnabled: false,
    failClosed: true,
    dependencies: ['core_academics'],
    routePrefixes: ['/institution/attendance', '/api/institution/attendance'],
  },
  library: {
    key: 'library',
    label: 'Library Department',
    description: 'Book catalogue, physical copies, QR-based issue/return, due dates, overdue records, and fines.',
    category: 'operations',
    phase: 'P0',
    defaultEnabled: false,
    failClosed: true,
    dependencies: ['smart_id'],
    routePrefixes: ['/institution/library', '/api/institution/library'],
  },
  smart_id: {
    key: 'smart_id',
    label: 'Smart ID Card (QR)',
    description: 'Opaque revocable QR ID cards, lost-card deactivation, replacement, role-aware scanning, and scan logs.',
    category: 'operations',
    phase: 'P0',
    defaultEnabled: false,
    failClosed: true,
    dependencies: [],
    routePrefixes: ['/institution/smart-id', '/api/institution/smart-id'],
  },
  student_web_portal: {
    key: 'student_web_portal',
    label: 'Student Web Portal',
    description: 'Enables web login and /student/* portal for students (does not affect the mobile app or parent access).',
    category: 'portal',
    phase: 'P0',
    defaultEnabled: false,
    failClosed: true,
    dependencies: [],
    routePrefixes: ['/student'],
  },
  principal_dashboard: {
    key: 'principal_dashboard',
    label: 'Principal Dashboard',
    description: 'Executive school overview combining academics, attendance, admissions, finance, approvals, and AI insights.',
    category: 'platform',
    phase: 'P0',
    defaultEnabled: false,
    failClosed: true,
    dependencies: [],
    routePrefixes: ['/institution/principal', '/api/institution/principal'],
  },
  approval_workflows: {
    key: 'approval_workflows',
    label: 'Approval Workflows',
    description: 'Cross-department maker-checker approval inbox for sensitive actions (refunds, discounts, leaves, payroll).',
    category: 'platform',
    phase: 'P0',
    defaultEnabled: false,
    failClosed: true,
    dependencies: [],
    routePrefixes: ['/institution/approvals', '/api/institution/approvals'],
  },

  // ── P2 Future Departments (strictly fail-closed, post-pilot) ────────────────
  transport: {
    key: 'transport',
    label: 'Transport Department',
    description: 'Vehicles, routes, stops, drivers, student allocation, boarding attendance, and future GPS tracking.',
    category: 'future',
    phase: 'P2',
    defaultEnabled: false,
    failClosed: true,
    dependencies: [],
    routePrefixes: ['/institution/transport', '/api/institution/transport'],
  },
  hostel: {
    key: 'hostel',
    label: 'Hostel Management',
    description: 'Rooms and beds, student allocation, hostel attendance, fees, visitor logs, and outing permissions.',
    category: 'future',
    phase: 'P2',
    defaultEnabled: false,
    failClosed: true,
    dependencies: [],
    routePrefixes: ['/institution/hostel', '/api/institution/hostel'],
  },
  reception: {
    key: 'reception',
    label: 'Reception & Front Office',
    description: 'Visitor management, walk-in enquiries, appointments, gate passes, student exits, and complaints.',
    category: 'future',
    phase: 'P2',
    defaultEnabled: false,
    failClosed: true,
    dependencies: [],
    routePrefixes: ['/institution/reception', '/api/institution/reception'],
  },
  inventory: {
    key: 'inventory',
    label: 'Inventory Management',
    description: 'Assets, stock levels, purchase records, allocations, and maintenance tracking.',
    category: 'future',
    phase: 'P2',
    defaultEnabled: false,
    failClosed: true,
    dependencies: [],
    routePrefixes: ['/institution/inventory', '/api/institution/inventory'],
  },
};

const KNOWN_KEY_SET = new Set<string>(ALL_FEATURE_KEYS);

export function isKnownModuleKey(key: string): key is ModuleKey {
  return KNOWN_KEY_SET.has(key);
}

export function getModuleDefinition(key: string): ModuleDefinition | null {
  return isKnownModuleKey(key) ? MODULE_REGISTRY[key] : null;
}

/**
 * Returns the default enabled state for a key.
 * Unknown keys fail closed (return false) to prevent typos from granting access.
 */
export function getDefaultModuleState(key: string): boolean {
  const def = getModuleDefinition(key);
  return def ? def.defaultEnabled : false;
}

export function shouldFailClosed(key: string): boolean {
  const def = getModuleDefinition(key);
  return def ? def.failClosed : true;
}

/**
 * Computes the effective boolean state for every registered module/feature key
 * by overlaying validated boolean values from `institutions.features`.
 */
export function resolveEffectiveModules(
  features: Record<string, unknown> | null | undefined
): Record<ModuleKey, boolean> {
  const resolved = {} as Record<ModuleKey, boolean>;
  const safeObj =
    features && typeof features === 'object' && !Array.isArray(features) ? features : {};

  for (const key of ALL_FEATURE_KEYS) {
    const def = MODULE_REGISTRY[key];
    if (Object.prototype.hasOwnProperty.call(safeObj, key) && typeof safeObj[key] === 'boolean') {
      resolved[key] = safeObj[key] as boolean;
    } else {
      resolved[key] = def.defaultEnabled;
    }
  }
  return resolved;
}

/**
 * Validates a partial feature/module toggle patch before merging into JSONB.
 * Rejects unknown keys and non-boolean values.
 */
export function validateModulePatch(
  patch: unknown
): { ok: true; patch: Partial<Record<ModuleKey, boolean>> } | { ok: false; error: string } {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return { ok: false, error: 'Module patch must be a JSON object of boolean flags.' };
  }

  const clean: Partial<Record<ModuleKey, boolean>> = {};
  for (const [key, value] of Object.entries(patch as Record<string, unknown>)) {
    if (!isKnownModuleKey(key)) {
      return { ok: false, error: `Unknown module key: "${key}".` };
    }
    if (typeof value !== 'boolean') {
      return { ok: false, error: `Module flag "${key}" must be a boolean.` };
    }
    clean[key] = value;
  }

  return { ok: true, patch: clean };
}

export function getModulesByPhase(phase: ModulePhase): readonly ModuleDefinition[] {
  return ALL_FEATURE_KEYS.map((key) => MODULE_REGISTRY[key]).filter((m) => m.phase === phase);
}
