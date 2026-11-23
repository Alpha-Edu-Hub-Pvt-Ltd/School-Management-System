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
  monthly_fee: number;
  per_student_fee?: number;
  base_fee?: number;
  payment_status?: 'paid' | 'pending' | 'overdue';
  next_due_date?: string;
  last_paid_at?: string;
  last_paid_amount?: number;
  billing_cycle?: string;
  notes?: string;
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
  status: 'healthy' | 'degraded' | 'operational';
  latency_ms: number;
  uptime_percentage: number;
  last_checked: string;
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

