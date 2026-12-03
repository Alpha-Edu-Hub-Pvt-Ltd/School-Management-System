// @ts-ignore
import { Pool } from 'pg';

declare global {
  // eslint-disable-next-line no-var
  var __supabaseDbPool: any | undefined;
  // eslint-disable-next-line no-var
  var __supabaseSchemaInitialized: boolean | undefined;
  // eslint-disable-next-line no-var
  var __supabaseSchemaInitPromise: Promise<void> | undefined;
  // eslint-disable-next-line no-var
  var __supabaseIndexesEnsured: boolean | undefined;
}

export function getDbPool(): any {
  if (!globalThis.__supabaseDbPool) {
    const connectionString = (process.env.SUPABASE_DATABASE_URL || process.env.DATABASE_URL || '').trim();

    if (!connectionString) {
      throw new Error('Database connection string not configured');
    }

    const isLocal = connectionString.includes('localhost') || connectionString.includes('127.0.0.1');

    globalThis.__supabaseDbPool = new Pool({
      connectionString,
      ssl: isLocal
        ? false
        : {
            rejectUnauthorized: false,
          },
      max: 20,
      min: 0,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
      query_timeout: 8000,
      statement_timeout: 8000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      allowExitOnIdle: true,
    });

    globalThis.__supabaseDbPool.on('error', (err: any) => {
      console.error('Unexpected error on idle PostgreSQL connection pool client:', err);
    });
  }

  return globalThis.__supabaseDbPool;
}

const HOT_INDEX_STATEMENTS = `
  CREATE INDEX IF NOT EXISTS idx_institutions_status_created ON institutions(status, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_institutions_slug ON institutions(slug);
  CREATE INDEX IF NOT EXISTS idx_inst_students_inst_status ON institutional_students(institution_id, status);
  CREATE INDEX IF NOT EXISTS idx_inst_students_inst_grade_sec ON institutional_students(institution_id, class_grade, section);
  CREATE INDEX IF NOT EXISTS idx_inst_students_email ON institutional_students(email);
  CREATE INDEX IF NOT EXISTS idx_inst_staff_inst_status ON institutional_staff(institution_id, status);
  CREATE INDEX IF NOT EXISTS idx_inst_staff_email ON institutional_staff(email);
  CREATE INDEX IF NOT EXISTS idx_inst_staff_code ON institutional_staff(staff_code);
  CREATE INDEX IF NOT EXISTS idx_inst_classes_inst_grade ON institutional_classes(institution_id, class_grade, section);
  CREATE INDEX IF NOT EXISTS idx_inst_enrollments_inst_cls ON institutional_enrollments(institution_id, class_id, status);
  CREATE INDEX IF NOT EXISTS idx_inst_enrollments_student ON institutional_enrollments(student_id);
  CREATE INDEX IF NOT EXISTS idx_inst_attendance_inst_date ON institutional_attendance_records(institution_id, date DESC);
  CREATE INDEX IF NOT EXISTS idx_inst_receipts_inst_created ON institutional_fee_receipts(institution_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_inst_receipts_tx ON institutional_fee_receipts(transaction_id);
  CREATE INDEX IF NOT EXISTS idx_inst_leaves_inst_status ON institutional_leave_applications(institution_id, status, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_inst_notices_inst_created ON institutional_notices(institution_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_inst_schedules_inst_created ON institutional_schedules(institution_id, created_at ASC);
  CREATE INDEX IF NOT EXISTS idx_inst_materials_inst_created ON institutional_study_materials(institution_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_sub_billing_inst_paid ON subscriptions_billing(institution_id, paid_at DESC, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
`;

/**
 * Ensures hot composite/lookup indexes exist on live Supabase tables once per warm runtime.
 * Runs asynchronously without blocking callers.
 */
export function ensurePerformanceIndexesInBackground(): void {
  if (globalThis.__supabaseIndexesEnsured) return;
  globalThis.__supabaseIndexesEnsured = true;
  try {
    const p = getDbPool();
    p.query(HOT_INDEX_STATEMENTS).catch(() => {
      // Non-fatal if optional tables are not yet provisioned in this environment
    });
  } catch {
    // Ignore when DB env is intentionally absent (e.g. static unit tests)
  }
}

/**
 * Self-healing idempotent schema runner: ensures all institutional,
 * academic examination, marks, schedules, onboarding, and platform telemetry tables exist.
 * Uses a shared promise lock so concurrent cold-start callers do not run duplicate DDL.
 */
export async function ensureCoreSchema(): Promise<void> {
  if (globalThis.__supabaseSchemaInitialized) return;
  if (globalThis.__supabaseSchemaInitPromise) {
    return globalThis.__supabaseSchemaInitPromise;
  }
  const p = getDbPool();
  globalThis.__supabaseSchemaInitPromise = (async () => {
    try {
    await p.query(`
      CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
      CREATE EXTENSION IF NOT EXISTS "pgcrypto";

      CREATE TABLE IF NOT EXISTS subscription_plans (
        id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        monthly_price NUMERIC(10, 2) NOT NULL,
        student_limit INTEGER NOT NULL,
        staff_limit INTEGER NOT NULL,
        description TEXT,
        features JSONB DEFAULT '[]'::jsonb,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) NOT NULL,
        slug VARCHAR(100) UNIQUE NOT NULL,
        domain VARCHAR(255),
        location VARCHAR(100) NOT NULL,
        city VARCHAR(100),
        state VARCHAR(100),
        contact_email VARCHAR(255),
        contact_phone VARCHAR(50),
        status VARCHAR(50) DEFAULT 'active',
        plan_id VARCHAR(50) REFERENCES subscription_plans(id),
        student_count INTEGER DEFAULT 0,
        staff_count INTEGER DEFAULT 0,
        max_student_capacity INTEGER DEFAULT 1000,
        max_staff_capacity INTEGER DEFAULT 100,
        logo_icon VARCHAR(50) DEFAULT 'school',
        monthly_fee NUMERIC(10, 2) DEFAULT 0,
        per_student_fee NUMERIC(10, 2) DEFAULT 0,
        base_fee NUMERIC(10, 2) DEFAULT 0,
        payment_status VARCHAR(50) DEFAULT 'paid',
        next_due_date DATE DEFAULT (CURRENT_DATE + INTERVAL '30 days'),
        last_paid_at TIMESTAMPTZ,
        last_paid_amount NUMERIC(10, 2) DEFAULT 0,
        billing_cycle VARCHAR(50) DEFAULT 'monthly',
        notes TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      ALTER TABLE institutions 
        ADD COLUMN IF NOT EXISTS per_student_fee NUMERIC(10, 2) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS base_fee NUMERIC(10, 2) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS payment_status VARCHAR(50) DEFAULT 'paid',
        ADD COLUMN IF NOT EXISTS next_due_date DATE DEFAULT (CURRENT_DATE + INTERVAL '30 days'),
        ADD COLUMN IF NOT EXISTS last_paid_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS last_paid_amount NUMERIC(10, 2) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS billing_cycle VARCHAR(50) DEFAULT 'monthly';

      CREATE TABLE IF NOT EXISTS subscriptions_billing (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        institution_id UUID,
        invoice_number VARCHAR(100),
        plan_id VARCHAR(50),
        amount NUMERIC NOT NULL,
        status VARCHAR(50) DEFAULT 'paid',
        billing_date TIMESTAMPTZ DEFAULT NOW(),
        due_date TIMESTAMPTZ,
        paid_at TIMESTAMPTZ,
        razorpay_order_id VARCHAR(255),
        razorpay_payment_id VARCHAR(255),
        razorpay_signature VARCHAR(255),
        student_count INTEGER DEFAULT 0,
        per_student_fee NUMERIC(10, 2) DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      ALTER TABLE subscriptions_billing
        ADD COLUMN IF NOT EXISTS razorpay_order_id VARCHAR(255),
        ADD COLUMN IF NOT EXISTS razorpay_payment_id VARCHAR(255),
        ADD COLUMN IF NOT EXISTS razorpay_signature VARCHAR(255),
        ADD COLUMN IF NOT EXISTS student_count INTEGER DEFAULT 0,
        ADD COLUMN IF NOT EXISTS per_student_fee NUMERIC(10, 2) DEFAULT 0;

      CREATE TABLE IF NOT EXISTS institution_support_queries (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        ticket_number VARCHAR(50) NOT NULL UNIQUE,
        institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
        institution_name VARCHAR(255) NOT NULL,
        contact_email VARCHAR(255),
        contact_phone VARCHAR(50),
        subject VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL DEFAULT 'Technical',
        priority VARCHAR(50) NOT NULL DEFAULT 'normal',
        status VARCHAR(50) NOT NULL DEFAULT 'open',
        message TEXT NOT NULL,
        resolution TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_support_queries_inst ON institution_support_queries(institution_id);
      CREATE INDEX IF NOT EXISTS idx_support_queries_status ON institution_support_queries(status);

      CREATE TABLE IF NOT EXISTS platform_metrics_history (
        id SERIAL PRIMARY KEY,
        month_label VARCHAR(50) NOT NULL,
        month_index INTEGER NOT NULL,
        year INTEGER NOT NULL,
        active_institutions INTEGER NOT NULL,
        total_students INTEGER NOT NULL,
        monthly_revenue NUMERIC(10, 2) NOT NULL
      );

      CREATE TABLE IF NOT EXISTS platform_system_health (
        id SERIAL PRIMARY KEY,
        service_name VARCHAR(255) NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'healthy',
        latency_ms INTEGER DEFAULT 24,
        uptime_percentage NUMERIC(5, 2) DEFAULT 99.98,
        last_checked TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS platform_activities (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        type VARCHAR(100) NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        color VARCHAR(50) DEFAULT 'blue',
        institution_id UUID,
        metadata JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS platform_users (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        full_name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL,
        role VARCHAR(100) DEFAULT 'super_admin',
        avatar_initials VARCHAR(10) DEFAULT 'VK',
        last_active TIMESTAMPTZ DEFAULT NOW(),
        status VARCHAR(50) DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        actor_name VARCHAR(255) DEFAULT 'Vikas Kumar',
        actor_email VARCHAR(255) DEFAULT 'vikas@alphaeduhub.com',
        action VARCHAR(100) NOT NULL,
        entity VARCHAR(100) NOT NULL,
        entity_id VARCHAR(100),
        details TEXT,
        ip_address VARCHAR(100) DEFAULT '103.24.12.89',
        severity VARCHAR(50) DEFAULT 'info',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutional_examinations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_id UUID NOT NULL,
        title VARCHAR(255) NOT NULL,
        academic_year VARCHAR(50) NOT NULL DEFAULT '2026-2027',
        term VARCHAR(50) NOT NULL DEFAULT 'Term 1',
        phase VARCHAR(50) NOT NULL DEFAULT 'Mid-Term',
        target_grades JSONB NOT NULL DEFAULT '["Class 10"]'::jsonb,
        sections JSONB NOT NULL DEFAULT '["A"]'::jsonb,
        subjects JSONB NOT NULL DEFAULT '[]'::jsonb,
        weightage NUMERIC NOT NULL DEFAULT 100,
        grading_scale_name VARCHAR(100) NOT NULL DEFAULT 'CBSE 9-Point Scale',
        status VARCHAR(50) NOT NULL DEFAULT 'Draft',
        start_date DATE,
        end_date DATE,
        instructions TEXT DEFAULT '',
        is_locked BOOLEAN DEFAULT false,
        published_at TIMESTAMP WITH TIME ZONE,
        created_by VARCHAR(255) DEFAULT 'Institutional Admin',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      ALTER TABLE institutional_examinations ADD COLUMN IF NOT EXISTS instructions TEXT DEFAULT '';
      ALTER TABLE institutional_examinations ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT false;

      CREATE TABLE IF NOT EXISTS institutional_exam_papers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_id UUID NOT NULL,
        exam_id UUID NOT NULL REFERENCES institutional_examinations(id) ON DELETE CASCADE,
        class_grade VARCHAR(50) NOT NULL,
        section VARCHAR(20) NOT NULL,
        subject VARCHAR(100) NOT NULL,
        paper_code VARCHAR(50),
        exam_date DATE NOT NULL,
        start_time VARCHAR(20) NOT NULL,
        end_time VARCHAR(20) NOT NULL,
        duration_minutes INTEGER DEFAULT 180,
        max_marks NUMERIC(5,2) DEFAULT 100,
        passing_marks NUMERIC(5,2) DEFAULT 33,
        exam_mode VARCHAR(50) DEFAULT 'Written',
        room_id UUID,
        room_number VARCHAR(50),
        invigilator_id UUID,
        invigilator_name VARCHAR(255),
        status VARCHAR(50) DEFAULT 'Scheduled',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutional_exam_rooms (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_id UUID NOT NULL,
        name VARCHAR(100) NOT NULL,
        room_number VARCHAR(50) NOT NULL,
        building VARCHAR(100) DEFAULT 'Main Academic Block',
        floor VARCHAR(50) DEFAULT 'Ground Floor',
        capacity INTEGER NOT NULL DEFAULT 40,
        bench_count INTEGER DEFAULT 20,
        students_per_bench INTEGER DEFAULT 2,
        row_count INTEGER DEFAULT 5,
        col_count INTEGER DEFAULT 4,
        arrangement_type VARCHAR(50) DEFAULT 'alternate_class',
        status VARCHAR(50) DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutional_exam_seating (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_id UUID NOT NULL,
        exam_id UUID NOT NULL REFERENCES institutional_examinations(id) ON DELETE CASCADE,
        paper_id UUID,
        room_id UUID,
        room_number VARCHAR(50) NOT NULL,
        student_id UUID NOT NULL,
        student_name VARCHAR(255) NOT NULL,
        roll_number VARCHAR(50),
        admission_number VARCHAR(50),
        class_grade VARCHAR(50) NOT NULL,
        section VARCHAR(20) NOT NULL,
        desk_number INTEGER NOT NULL,
        seat_label VARCHAR(50),
        row_number INTEGER,
        col_number INTEGER,
        exam_date DATE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutional_exam_duties (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_id UUID NOT NULL,
        exam_id UUID NOT NULL REFERENCES institutional_examinations(id) ON DELETE CASCADE,
        paper_id UUID,
        staff_id UUID NOT NULL,
        staff_name VARCHAR(255) NOT NULL,
        staff_email VARCHAR(255),
        role VARCHAR(100) DEFAULT 'Room Invigilator',
        room_id UUID,
        room_number VARCHAR(50),
        exam_date DATE NOT NULL,
        start_time VARCHAR(20) NOT NULL,
        end_time VARCHAR(20) NOT NULL,
        status VARCHAR(50) DEFAULT 'Assigned',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutional_exam_marks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_id UUID NOT NULL,
        exam_id UUID NOT NULL,
        student_id UUID NOT NULL,
        student_name VARCHAR(255) NOT NULL,
        student_code VARCHAR(100) NOT NULL,
        class_grade VARCHAR(50) NOT NULL,
        section VARCHAR(20) NOT NULL,
        subject VARCHAR(100) NOT NULL,
        marks_obtained NUMERIC DEFAULT 0,
        max_marks NUMERIC NOT NULL DEFAULT 100,
        percentage NUMERIC DEFAULT 0,
        grade VARCHAR(10) DEFAULT 'F',
        grade_point NUMERIC DEFAULT 0,
        is_pass BOOLEAN DEFAULT TRUE,
        is_absent BOOLEAN DEFAULT FALSE,
        is_exempted BOOLEAN DEFAULT FALSE,
        grace_marks NUMERIC DEFAULT 0,
        moderation_marks NUMERIC DEFAULT 0,
        retest_marks NUMERIC,
        evaluator_name VARCHAR(255) DEFAULT 'Faculty Member',
        remarks TEXT,
        correction_history JSONB DEFAULT '[]'::jsonb,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutional_grading_scales (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_id UUID NOT NULL,
        scale_name VARCHAR(100) NOT NULL,
        is_default BOOLEAN NOT NULL DEFAULT TRUE,
        pass_percentage NUMERIC NOT NULL DEFAULT 33,
        grades JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
      ALTER TABLE institutional_grading_scales ADD COLUMN IF NOT EXISTS scale_name VARCHAR(100);

      CREATE TABLE IF NOT EXISTS institutional_result_audits (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_id UUID NOT NULL,
        exam_id UUID,
        action VARCHAR(100) NOT NULL,
        actor_name VARCHAR(255) NOT NULL,
        actor_role VARCHAR(100) NOT NULL,
        details TEXT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutional_students (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_id UUID NOT NULL,
        admission_number VARCHAR(50),
        first_name VARCHAR(100) NOT NULL,
        last_name VARCHAR(100),
        date_of_birth DATE,
        gender VARCHAR(20),
        blood_group VARCHAR(10),
        class_grade VARCHAR(50) NOT NULL,
        section VARCHAR(20) NOT NULL,
        roll_number VARCHAR(50),
        academic_year VARCHAR(50) DEFAULT '2026-2027',
        parent_name VARCHAR(255),
        parent_phone VARCHAR(50),
        parent_email VARCHAR(255),
        attendance_percentage NUMERIC(5,2) DEFAULT 95.0,
        fee_status VARCHAR(50) DEFAULT 'paid',
        status VARCHAR(50) DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutional_staff (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_id UUID NOT NULL,
        employee_id VARCHAR(50),
        first_name VARCHAR(100) NOT NULL,
        last_name VARCHAR(100),
        email VARCHAR(255),
        phone VARCHAR(50),
        role VARCHAR(50) DEFAULT 'teacher',
        department VARCHAR(100),
        designation VARCHAR(100),
        assigned_grade VARCHAR(50),
        assigned_section VARCHAR(20),
        assigned_subject VARCHAR(100),
        attendance_percentage NUMERIC(5,2) DEFAULT 96.0,
        status VARCHAR(50) DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutional_infrastructure (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_id UUID NOT NULL,
        room_number VARCHAR(50) NOT NULL,
        name VARCHAR(100),
        space_type VARCHAR(100) DEFAULT 'classroom',
        standard_capacity INTEGER DEFAULT 40,
        exam_capacity INTEGER DEFAULT 30,
        assigned_grade VARCHAR(50),
        assigned_section VARCHAR(20),
        has_smartboard BOOLEAN DEFAULT TRUE,
        status VARCHAR(50) DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutional_schedules (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_id UUID NOT NULL,
        time_slot VARCHAR(50) NOT NULL,
        title VARCHAR(255) NOT NULL,
        subtitle VARCHAR(255),
        event_type VARCHAR(50) DEFAULT 'academic',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutional_notices (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_id UUID NOT NULL,
        title VARCHAR(255) NOT NULL,
        content TEXT NOT NULL,
        target_audience VARCHAR(50) DEFAULT 'all',
        priority VARCHAR(20) DEFAULT 'normal',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutional_assignments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_id UUID NOT NULL,
        teacher_id UUID,
        teacher_name VARCHAR(255) NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        class_target VARCHAR(100) NOT NULL,
        class_grade VARCHAR(50),
        section VARCHAR(20),
        subject VARCHAR(100) NOT NULL,
        assignment_type VARCHAR(50) DEFAULT 'homework',
        assigned_date DATE DEFAULT CURRENT_DATE,
        due_date DATE NOT NULL,
        max_marks INTEGER DEFAULT 20,
        total_students INTEGER DEFAULT 0,
        total_submissions INTEGER DEFAULT 0,
        evaluated_count INTEGER DEFAULT 0,
        status VARCHAR(50) DEFAULT 'active',
        instructions TEXT,
        attachments JSONB DEFAULT '[]'::jsonb,
        submissions JSONB DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutional_timetable_master (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_id UUID NOT NULL,
        academic_year VARCHAR(50) DEFAULT '2026 - 27',
        status VARCHAR(50) DEFAULT 'published',
        class_name VARCHAR(100) NOT NULL,
        grade VARCHAR(50) NOT NULL,
        section VARCHAR(20) NOT NULL,
        room_number VARCHAR(50) NOT NULL,
        day_of_week VARCHAR(50) NOT NULL,
        period_number INTEGER NOT NULL,
        time_slot VARCHAR(50) NOT NULL,
        start_time VARCHAR(50) NOT NULL,
        end_time VARCHAR(50) NOT NULL,
        subject VARCHAR(100) NOT NULL,
        teacher_id UUID,
        teacher_name VARCHAR(255) NOT NULL,
        is_break BOOLEAN DEFAULT false,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutional_period_slots (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_id UUID NOT NULL,
        slot_order INTEGER NOT NULL,
        label VARCHAR(100) NOT NULL,
        start_time VARCHAR(50) NOT NULL,
        end_time VARCHAR(50) NOT NULL,
        is_break BOOLEAN DEFAULT false,
        break_name VARCHAR(100),
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS onboarding_meetings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        institution_name VARCHAR(255) NOT NULL,
        contact_name VARCHAR(255) NOT NULL,
        contact_email VARCHAR(255) NOT NULL,
        contact_phone VARCHAR(50),
        scheduled_date DATE NOT NULL,
        time_slot VARCHAR(50) NOT NULL,
        meeting_platform VARCHAR(50) DEFAULT 'Google Meet',
        meeting_link VARCHAR(255),
        institution_type VARCHAR(100),
        estimated_students INTEGER,
        notes TEXT,
        status VARCHAR(50) DEFAULT 'scheduled',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_inst_exams_inst ON institutional_examinations(institution_id);
      CREATE INDEX IF NOT EXISTS idx_inst_exam_papers_exam ON institutional_exam_papers(exam_id);
      CREATE INDEX IF NOT EXISTS idx_inst_exam_papers_grade_sec ON institutional_exam_papers(class_grade, section);
      CREATE INDEX IF NOT EXISTS idx_inst_exam_rooms_inst ON institutional_exam_rooms(institution_id);
      CREATE INDEX IF NOT EXISTS idx_inst_exam_seating_exam ON institutional_exam_seating(exam_id);
      CREATE INDEX IF NOT EXISTS idx_inst_exam_seating_room ON institutional_exam_seating(room_id);
      CREATE INDEX IF NOT EXISTS idx_inst_exam_seating_student ON institutional_exam_seating(student_id);
      CREATE INDEX IF NOT EXISTS idx_inst_exam_duties_exam ON institutional_exam_duties(exam_id);
      CREATE INDEX IF NOT EXISTS idx_inst_exam_duties_staff ON institutional_exam_duties(staff_id);
      CREATE INDEX IF NOT EXISTS idx_inst_marks_exam ON institutional_exam_marks(exam_id);
      CREATE INDEX IF NOT EXISTS idx_inst_marks_student ON institutional_exam_marks(student_id);
      CREATE INDEX IF NOT EXISTS idx_inst_marks_grade_sec ON institutional_exam_marks(class_grade, section);
      CREATE INDEX IF NOT EXISTS idx_inst_audits_exam ON institutional_result_audits(exam_id);
      CREATE INDEX IF NOT EXISTS idx_inst_assignments_inst ON institutional_assignments(institution_id);
      CREATE INDEX IF NOT EXISTS idx_inst_timetable_inst ON institutional_timetable_master(institution_id);
      CREATE INDEX IF NOT EXISTS idx_inst_period_slots_inst ON institutional_period_slots(institution_id);

      -- Idempotent baseline seed for system health if empty
      INSERT INTO platform_system_health (id, service_name, status, latency_ms, uptime_percentage)
      VALUES 
        (1, 'API Gateway & Edge Network', 'healthy', 18, 99.99),
        (2, 'PostgreSQL Multi-Tenant DB', 'healthy', 22, 99.98),
        (3, 'Authentication & RBAC', 'healthy', 15, 100.00),
        (4, 'Storage Engine & Assets', 'healthy', 31, 99.95),
        (5, 'Audit Log & Event Pipeline', 'healthy', 19, 99.99)
      ON CONFLICT (id) DO NOTHING;

      -- Idempotent baseline seed for subscription plans if empty
      INSERT INTO subscription_plans (id, name, monthly_price, student_limit, staff_limit, description, features)
      VALUES
        ('starter', 'Starter', 5999.00, 500, 40, 'Basic institutional management suite', '[]'::jsonb),
        ('growth', 'Growth', 8999.00, 1000, 80, 'Intermediate package for growing schools', '[]'::jsonb),
        ('professional', 'Professional', 14999.00, 2500, 180, 'Full feature access with high capacity', '[]'::jsonb),
        ('enterprise', 'Enterprise', 24999.00, 6000, 400, 'Custom capacity, priority SLA and dedicated infrastructure', '[]'::jsonb)
      ON CONFLICT (id) DO NOTHING;

      ${HOT_INDEX_STATEMENTS}
    `);
    globalThis.__supabaseSchemaInitialized = true;
    globalThis.__supabaseIndexesEnsured = true;
  } catch (err) {
    console.warn('Auto-schema initialization notice:', (err as any)?.message || err);
  } finally {
    globalThis.__supabaseSchemaInitPromise = undefined;
  }
  })();
  return globalThis.__supabaseSchemaInitPromise;
}

export class DatabaseUnavailableError extends Error {
  statusCode = 503;
  code = 'DATABASE_UNAVAILABLE';

  constructor(message = 'Database service is unavailable', cause?: unknown) {
    super(message);
    this.name = 'DatabaseUnavailableError';
    if (cause instanceof Error && cause.stack) {
      this.stack = `${this.name}: ${message}\nCaused by: ${cause.stack}`;
    }
  }
}

const DB_CONNECTION_ERROR_CODES = new Set([
  '28P01', // invalid_password
  '28000', // invalid_authorization_specification
  'ECONNREFUSED',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  '57P03', // cannot_connect_now
  '53300', // too_many_connections
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08006', // connection_failure
]);

export function isDatabaseConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { name?: string; code?: string; statusCode?: number; message?: string };
  if (err instanceof DatabaseUnavailableError || anyErr.name === 'DatabaseUnavailableError' || anyErr.statusCode === 503) {
    return true;
  }
  if (anyErr.code && DB_CONNECTION_ERROR_CODES.has(anyErr.code)) {
    return true;
  }
  const msg = String(anyErr.message || '').toLowerCase();
  return (
    msg.includes('database connection string not configured') ||
    msg.includes('password authentication failed') ||
    msg.includes('connection terminated unexpectedly') ||
    msg.includes('timeout exceeded when trying to connect') ||
    msg.includes('query read timeout') ||
    msg.includes('statement timeout') ||
    msg.includes('connection timeout') ||
    msg.includes('too many clients') ||
    msg.includes('econnrefused')
  );
}

export function getHttpErrorStatus(err: unknown, fallback = 500): number {
  if (err instanceof SyntaxError) return 400;
  return isDatabaseConnectionError(err) ? 503 : fallback;
}

/**
 * Use in optional secondary query `.catch(fallbackOnOptionalError([]))` blocks
 * so real database connection/outage errors propagate as 503 instead of ghosting 200 OK [].
 */
export function fallbackOnOptionalError<T>(fallback: T): (err: unknown) => T {
  return (err: unknown) => {
    if (isDatabaseConnectionError(err)) {
      throw err;
    }
    return fallback;
  };
}

export async function checkDbHealth(): Promise<{ ok: boolean; error?: string }> {
  try {
    await getDbPool().query('SELECT 1');
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function query<T = any>(text: string, params?: any[]): Promise<T[]> {
  const p = getDbPool();
  ensurePerformanceIndexesInBackground();
  try {
    const result = await p.query(text, params);
    return result.rows as T[];
  } catch (err: any) {
    // If relation does not exist (PostgreSQL code 42P01), auto-heal schema and retry query once
    if (err?.code === '42P01') {
      try {
        await ensureCoreSchema();
        const retryResult = await p.query(text, params);
        return retryResult.rows as T[];
      } catch (retryErr) {
        throw retryErr;
      }
    }
    throw err;
  }
}


// Legacy Prisma exports retained solely for compatibility
import { PrismaClient } from '@prisma/client';

// Global PrismaClient singleton for connection reuse
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

globalForPrisma.prisma = prisma;

const GLOBAL_MODELS = new Set(['SubscriptionPlan', 'Tenant', 'RefreshToken']);

function isGlobalModel(model: string): boolean {
  return GLOBAL_MODELS.has(model);
}

/**
 * Creates a tenant-isolated Prisma Client instance.
 * Automatically injects tenantId into query where clauses and mutation payloads
 * across ALL operations: findFirst, findFirstOrThrow, findUnique, findUniqueOrThrow,
 * findMany, count, aggregate, groupBy, create, createMany, update, updateMany,
 * upsert, delete, deleteMany.
 *
 * Excluded global models:
 * - SubscriptionPlan
 * - Tenant (queried globally by Super Admin or domain resolution pipeline)
 * - RefreshToken (user-linked auth session tokens)
 */
export function getTenantDb(tenantId: string) {
  if (!tenantId) {
    throw new Error('Tenant isolation security error: tenantId is required to instantiate tenant client');
  }

  return prisma.$extends({
    name: 'tenant-isolation',
    query: {
      $allModels: {
        async findMany({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async findFirst({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async findFirstOrThrow({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async findUnique({ model, args }) {
          if (isGlobalModel(model)) return (prisma as any)[model].findUnique(args);
          return (prisma as any)[model].findFirst({
            ...args,
            where: { ...(args.where || {}), tenantId },
          });
        },
        async findUniqueOrThrow({ model, args }) {
          if (isGlobalModel(model)) return (prisma as any)[model].findUniqueOrThrow(args);
          return (prisma as any)[model].findFirstOrThrow({
            ...args,
            where: { ...(args.where || {}), tenantId },
          });
        },
        async count({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async aggregate({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async groupBy({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async create({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          (args.data as Record<string, unknown>).tenantId = tenantId;
          return query(args);
        },
        async createMany({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          if (Array.isArray(args.data)) {
            args.data = args.data.map((item) => ({ ...item, tenantId }));
          } else {
            (args.data as Record<string, unknown>).tenantId = tenantId;
          }
          return query(args);
        },
        async update({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async updateMany({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async upsert({ model, args }) {
          if (isGlobalModel(model)) return (prisma as any)[model].upsert(args);
          return prisma.$transaction(async (tx) => {
            const existing = await (tx as any)[model].findFirst({
              where: { ...(args.where || {}), tenantId },
            });
            if (existing) {
              return (tx as any)[model].update({
                where: { id: existing.id },
                data: args.update,
                select: args.select,
                include: args.include,
              });
            } else {
              return (tx as any)[model].create({
                data: { ...(args.create || {}), tenantId },
                select: args.select,
                include: args.include,
              });
            }
          });
        },
        async delete({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async deleteMany({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
      },
    },
  });
}

export type TenantDbClient = ReturnType<typeof getTenantDb>;

