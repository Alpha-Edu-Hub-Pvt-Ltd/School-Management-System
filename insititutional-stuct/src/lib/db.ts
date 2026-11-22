// @ts-ignore
import { Pool } from 'pg';

// Supabase project direct IPv6 address (matches db.yfqklviecoirahttyhul.supabase.co)
const SUPABASE_IPV6_HOST = '2406:da14:1772:ea00:18d3:54d6:ede:f87f';

declare global {
  // eslint-disable-next-line no-var
  var __supabaseDbPool: any | undefined;
  // eslint-disable-next-line no-var
  var __supabaseSchemaInitialized: boolean | undefined;
}

export function getDbPool(): any {
  if (!globalThis.__supabaseDbPool) {
    let connectionString =
      process.env.SUPABASE_DATABASE_URL ||
      (process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('localhost') && !process.env.DATABASE_URL.includes('127.0.0.1')
        ? process.env.DATABASE_URL
        : null) ||
      'postgresql://postgres:anu0110W%40%21%21@[2406:da14:1772:ea00:18d3:54d6:ede:f87f]:5432/postgres';

    // Fix host if it's pointing to the IPv6-only hostname without bracket format
    if (connectionString && connectionString.includes('db.yfqklviecoirahttyhul.supabase.co')) {
      connectionString = connectionString.replace(
        'db.yfqklviecoirahttyhul.supabase.co',
        `[${SUPABASE_IPV6_HOST}]`
      );
    }

    if (connectionString) {
      globalThis.__supabaseDbPool = new Pool({
        connectionString,
        ssl: {
          rejectUnauthorized: false,
        },
        max: 15,
        min: 2,
        idleTimeoutMillis: 120000,
        connectionTimeoutMillis: 5000,
      });
    } else {
      let host = process.env.DB_HOST || SUPABASE_IPV6_HOST;
      if (host.includes('db.yfqklviecoirahttyhul.supabase.co')) {
        host = SUPABASE_IPV6_HOST;
      }
      globalThis.__supabaseDbPool = new Pool({
        host,
        port: parseInt(process.env.DB_PORT || '5432', 10),
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || 'anu0110W@!!',
        database: process.env.DB_NAME || 'postgres',
        ssl: {
          rejectUnauthorized: false,
        },
        max: 15,
        min: 2,
        idleTimeoutMillis: 120000,
        connectionTimeoutMillis: 5000,
      });
    }

    globalThis.__supabaseDbPool.on('error', (err: any) => {
      console.error('Unexpected error on idle PostgreSQL connection pool client:', err);
    });

    // Non-blocking background warm-up & schema initialization
    try {
      globalThis.__supabaseDbPool.query('SELECT 1').catch(() => {});
      ensureCoreSchema().catch(() => {});
    } catch {}
  }

  return globalThis.__supabaseDbPool;
}

/**
 * Self-healing idempotent schema runner: ensures all institutional,
 * academic examination, marks, schedules, and onboarding tables exist.
 */
export async function ensureCoreSchema(): Promise<void> {
  if (globalThis.__supabaseSchemaInitialized) return;
  const p = getDbPool();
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
        notes TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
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
        published_at TIMESTAMP WITH TIME ZONE,
        created_by VARCHAR(255) DEFAULT 'Institutional Admin',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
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
        name VARCHAR(100) NOT NULL,
        is_default BOOLEAN NOT NULL DEFAULT TRUE,
        pass_percentage NUMERIC NOT NULL DEFAULT 33,
        grades JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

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
      CREATE INDEX IF NOT EXISTS idx_inst_marks_exam ON institutional_exam_marks(exam_id);
      CREATE INDEX IF NOT EXISTS idx_inst_marks_student ON institutional_exam_marks(student_id);
      CREATE INDEX IF NOT EXISTS idx_inst_marks_grade_sec ON institutional_exam_marks(class_grade, section);
      CREATE INDEX IF NOT EXISTS idx_inst_audits_exam ON institutional_result_audits(exam_id);
    `);
    globalThis.__supabaseSchemaInitialized = true;
  } catch (err) {
    console.warn('Auto-schema initialization notice:', (err as any)?.message || err);
  }
}

export async function query<T = any>(text: string, params?: any[]): Promise<T[]> {
  const p = getDbPool();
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
