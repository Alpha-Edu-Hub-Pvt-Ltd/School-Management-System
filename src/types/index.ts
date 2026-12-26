export const Role = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  TEACHER: 'TEACHER',
  ACCOUNTANT: 'ACCOUNTANT',
  PARENT: 'PARENT',
  STUDENT: 'STUDENT',
} as const;

export type RoleType = (typeof Role)[keyof typeof Role];

export const SubscriptionStatus = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  SUSPENDED: 'SUSPENDED',
} as const;

export const AttendanceStatus = {
  PRESENT: 'PRESENT',
  ABSENT: 'ABSENT',
  LATE: 'LATE',
  HALF_DAY: 'HALF_DAY',
  EXCUSED: 'EXCUSED',
} as const;

export const FeeFrequency = {
  MONTHLY: 'MONTHLY',
  QUARTERLY: 'QUARTERLY',
  SEMI_ANNUAL: 'SEMI_ANNUAL',
  ANNUAL: 'ANNUAL',
  ONE_TIME: 'ONE_TIME',
} as const;

export const InvoiceStatus = {
  PENDING: 'PENDING',
  PARTIAL: 'PARTIAL',
  PAID: 'PAID',
  OVERDUE: 'OVERDUE',
  CANCELLED: 'CANCELLED',
} as const;

export const PaymentMethod = {
  RAZORPAY_UPI: 'RAZORPAY_UPI',
  RAZORPAY_CARD: 'RAZORPAY_CARD',
  RAZORPAY_NETBANKING: 'RAZORPAY_NETBANKING',
  RAZORPAY_WALLET: 'RAZORPAY_WALLET',
  CASH: 'CASH',
  CHEQUE: 'CHEQUE',
  BANK_TRANSFER: 'BANK_TRANSFER',
  POS: 'POS',
} as const;

export const NoticePriority = {
  NORMAL: 'NORMAL',
  IMPORTANT: 'IMPORTANT',
  URGENT: 'URGENT',
} as const;

export const NoticeAudience = {
  ALL: 'ALL',
  TEACHERS: 'TEACHERS',
  PARENTS: 'PARENTS',
  STUDENTS: 'STUDENTS',
  SPECIFIC_CLASSES: 'SPECIFIC_CLASSES',
} as const;

export const AdmissionStatus = {
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  DOCUMENT_VERIFIED: 'DOCUMENT_VERIFIED',
  INTERVIEW_SCHEDULED: 'INTERVIEW_SCHEDULED',
  APPROVED: 'APPROVED',
  ENROLLED: 'ENROLLED',
  REJECTED: 'REJECTED',
} as const;

export type AdmissionStatusType = (typeof AdmissionStatus)[keyof typeof AdmissionStatus];

export const SubstitutionStatus = {
  ASSIGNED: 'ASSIGNED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;

export type SubstitutionStatusType = (typeof SubstitutionStatus)[keyof typeof SubstitutionStatus];

export const NotificationType = {
  GENERAL: 'GENERAL',
  ATTENDANCE: 'ATTENDANCE',
  FEE: 'FEE',
  EXAM: 'EXAM',
  EVENT: 'EVENT',
  SYSTEM: 'SYSTEM',
  LEAVE: 'LEAVE',
  COMPLAINT: 'COMPLAINT',
} as const;

export type NotificationTypeEnum = (typeof NotificationType)[keyof typeof NotificationType];

export const EventCategory = {
  ACADEMIC: 'ACADEMIC',
  CULTURAL: 'CULTURAL',
  SPORTS: 'SPORTS',
  ANNOUNCEMENT: 'ANNOUNCEMENT',
} as const;

export type EventCategoryEnum = (typeof EventCategory)[keyof typeof EventCategory];

export const HolidayType = {
  NATIONAL: 'NATIONAL',
  STATE: 'STATE',
  SCHOOL: 'SCHOOL',
  EXAM_BREAK: 'EXAM_BREAK',
} as const;

export type HolidayTypeEnum = (typeof HolidayType)[keyof typeof HolidayType];

export const ContactCategory = {
  MEDICAL: 'MEDICAL',
  ADMINISTRATION: 'ADMINISTRATION',
  SECURITY: 'SECURITY',
  FIRE: 'FIRE',
  POLICE: 'POLICE',
  OTHER: 'OTHER',
} as const;

export type ContactCategoryEnum = (typeof ContactCategory)[keyof typeof ContactCategory];


// ----------------------------------------------------------------------------
// TENANT CONTEXT & AUTH TYPES
// ----------------------------------------------------------------------------

export interface TenantContext {
  tenantId: string;
  slug: string;
  name: string;
  customDomain?: string | null;
  branding?: {
    primaryColor: string;
    secondaryColor: string;
    accentColor: string;
    logoUrl: string | null;
    faviconUrl: string | null;
    tagline: string | null;
  } | null;
}

export interface JWTPayload {
  sub: string; // userId
  tenantId: string | null; // null for Super Admin
  role: RoleType;
  email: string;
  firstName?: string;
  lastName?: string;
  mustChangePassword?: boolean;
  /** Signed read-only workspace keys for department page routing; APIs always re-verify live DB permissions. */
  erpWorkspaces?: string[];
  iat?: number;
  issuedAtMs?: number;
  exp?: number;
}

export interface UserSession {
  userId: string;
  tenantId: string | null;
  role: RoleType;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string | null;
  mustChangePassword?: boolean;
}

export interface AuthResult {
  success: boolean;
  user?: UserSession;
  redirectUrl?: string;
  error?: string;
  code?: string;
  requiresOtp?: boolean;
  challengeId?: string;
  emailHint?: string;
  role?: RoleType;
}

// ----------------------------------------------------------------------------
// API STANDARD ENVELOPE
// ----------------------------------------------------------------------------

export interface ApiResponse<T = unknown> {
  success: boolean;
  data: T | null;
  error: {
    code: string;
    message: string;
    details?: Array<{ field?: string; message: string }> | null;
  } | null;
  meta: {
    timestamp: string;
    requestId: string;
    tenantId?: string | null;
    total?: number;
  };
}

export const ApplicationStatus = {
  PENDING: 'PENDING',
  UNDER_REVIEW: 'UNDER_REVIEW',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
} as const;

export type ApplicationStatusType = (typeof ApplicationStatus)[keyof typeof ApplicationStatus];

export type InstitutionStatus = 'active' | 'pending' | 'inactive' | 'suspended';
export type PlanTier = 'starter' | 'growth' | 'professional' | 'enterprise';

export interface Institution {
  id: string;
  name: string;
  slug: string;
  domain?: string;
  location: string;
  city?: string;
  state?: string;
  contact_email?: string;
  contact_phone?: string;
  status: InstitutionStatus;
  plan_id: PlanTier;
  student_count: number;
  staff_count: number;
  max_student_capacity: number;
  max_staff_capacity: number;
  logo_icon?: string;
  logo_url?: string | null;
  app_display_name?: string | null;
  primary_color?: string | null;
  teacher_primary_color?: string | null;
  tagline?: string | null;
  features?: Record<string, boolean> | null;
  current_academic_year?: string | null;
  monthly_fee: number;
  per_student_fee?: number;
  base_fee?: number;
  payment_status?: 'paid' | 'pending' | 'overdue';
  next_due_date?: string;
  last_paid_at?: string;
  last_paid_amount?: number;
  billing_cycle?: string;
  metadata?: Record<string, any>;
  created_at: string;
  updated_at?: string;
}

export interface SupportQuery {
  id: string;
  ticket_number: string;
  institution_id: string;
  institution_name: string;
  contact_email?: string;
  contact_phone?: string;
  subject: string;
  category: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  message: string;
  resolution?: string;
  created_at: string;
  updated_at?: string;
}

export interface SubscriptionPlan {
  id: PlanTier;
  name: string;
  monthly_price: number;
  student_limit: number;
  staff_limit: number;
  description?: string;
  features: string[];
  is_active: boolean;
  created_at?: string;
}

export interface PlatformActivity {
  id: string;
  type: string;
  title: string;
  description: string;
  color: 'purple' | 'blue' | 'green' | 'amber' | 'rose';
  created_at: string;
  institution_id?: string;
  time_ago?: string;
}

export interface AuditLog {
  id: string;
  actor_name: string;
  actor_email: string;
  action: string;
  entity: string;
  entity_id?: string;
  details?: string;
  ip_address: string;
  severity: 'info' | 'warning' | 'critical';
  created_at: string;
  time_ago?: string;
}

export interface MetricsHistoryPoint {
  id: number;
  month_label: string;
  month_index: number;
  year: number;
  active_institutions: number;
  total_students: number;
  monthly_revenue: number;
}

export interface SystemHealthItem {
  id: number;
  service_name: string;
  status: 'healthy' | 'degraded' | 'operational' | null;
  latency_ms: number | null;
  uptime_percentage: number | null;
  last_checked: string | null;
}

export interface PlatformUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
  avatar_initials: string;
  status: string;
  last_active: string;
}

export interface DashboardSummary {
  totalInstitutions: number;
  institutionsTrend: string;
  totalStudents: number;
  studentsTrend: string;
  totalStaff: number;
  staffTrend: string;
  monthlyRevenue: number;
  monthlyRevenueFormatted: string;
  revenueTrend: string;
  pendingApprovalsCount: number;
}

export interface DashboardPayload {
  summary: DashboardSummary;
  growthHistory: MetricsHistoryPoint[];
  recentInstitutions: Institution[];
  recentActivities: PlatformActivity[];
  systemHealth: SystemHealthItem[];
  subscriptionPlans: SubscriptionPlan[];
}

export type SpaceType =
  | 'classroom'
  | 'science_lab'
  | 'computer_lab'
  | 'library'
  | 'staff_room'
  | 'exam_hall'
  | 'restroom'
  | 'sports_facility'
  | 'auditorium'
  | 'cafeteria'
  | 'admin_office';

export interface InfrastructureSpace {
  id: string;
  institution_id: string;
  room_number: string;
  name: string;
  space_type: SpaceType;
  building_block: string;
  floor_number: string;
  assigned_grade?: string | null;
  assigned_section?: string | null;
  standard_capacity: number;
  exam_capacity: number;
  exam_rows: number;
  exam_columns: number;
  has_smartboard: boolean;
  has_projector: boolean;
  has_air_conditioning: boolean;
  has_lab_stations: boolean;
  lab_workstation_count: number;
  is_wheelchair_accessible: boolean;
  has_cctv_surveillance: boolean;
  staff_workstations_count: number;
  nearest_restroom_distance_m?: number | null;
  status: 'operational' | 'under_maintenance' | 'reserved_for_exams' | 'decommissioned';
  notes?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface InfrastructureSummary {
  totalSpaces: number;
  totalRegularCapacity: number;
  totalExamCapacity: number;
  classroomCount: number;
  labCount: number;
  staffWorkstationsCount: number;
  smartSpacesCount: number;
}
