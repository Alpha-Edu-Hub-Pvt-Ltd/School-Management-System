CREATE TABLE IF NOT EXISTS institutional_attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL,
  student_id UUID,
  student_code VARCHAR(80),
  class_id UUID,
  section_id UUID,
  date DATE NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'PRESENT',
  remarks TEXT,
  marked_by VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS institutional_staff_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL,
  user_id VARCHAR(255) NOT NULL,
  date DATE NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'PRESENT',
  check_in_time TIMESTAMPTZ,
  check_out_time TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS institutional_admissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL,
  application_number VARCHAR(60) NOT NULL,
  class_grade VARCHAR(80),
  student_first_name VARCHAR(100) NOT NULL,
  student_last_name VARCHAR(100),
  date_of_birth DATE,
  gender VARCHAR(20),
  blood_group VARCHAR(20),
  parent_name VARCHAR(255) NOT NULL,
  parent_phone VARCHAR(50) NOT NULL,
  parent_email VARCHAR(255),
  address TEXT,
  status VARCHAR(40) DEFAULT 'SUBMITTED',
  admin_remarks TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS institutional_timetable_configs (
  institution_id UUID PRIMARY KEY,
  working_days JSONB NOT NULL DEFAULT '["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"]'::jsonb,
  saturday_periods_limit INTEGER DEFAULT 4,
  max_consecutive_periods INTEGER DEFAULT 3,
  lab_rooms JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS institutional_timetable_drafts (
  institution_id UUID PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS institutional_ai_conversations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id TEXT NOT NULL,
      tenant_id TEXT,
      title VARCHAR(120) NOT NULL DEFAULT 'New Chat',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE INDEX IF NOT EXISTS idx_ai_conv_user_tenant ON institutional_ai_conversations(user_id, tenant_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS institutional_ai_messages (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      conversation_id UUID NOT NULL REFERENCES institutional_ai_conversations(id),
      role VARCHAR(20) NOT NULL,
      content TEXT NOT NULL,
      metadata JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

CREATE INDEX IF NOT EXISTS idx_ai_msg_conv ON institutional_ai_messages(conversation_id, created_at ASC);

CREATE TABLE IF NOT EXISTS platform_contact_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(150) NOT NULL,
  school_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(60) NOT NULL,
  message TEXT NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'new',
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contact_inquiries_created ON platform_contact_inquiries(created_at DESC);

CREATE TABLE IF NOT EXISTS institutional_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL,
  class_grade VARCHAR(50) NOT NULL,
  section VARCHAR(20) NOT NULL,
  class_label TEXT,
  academic_year TEXT,
  room_number TEXT,
  homeroom_teacher_id UUID,
  homeroom_teacher_name TEXT,
  subjects JSONB DEFAULT '[]',
  max_capacity INTEGER DEFAULT 40,
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (institution_id, id)
);
-- New installs require normalized class uniqueness. Existing schemas can apply
-- the index only when their rows already satisfy it.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM institutional_classes
    GROUP BY institution_id, lower(trim(class_grade)), upper(trim(section))
    HAVING count(*) > 1
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS idx_inst_normalized_class
      ON institutional_classes (institution_id, lower(trim(class_grade)), upper(trim(section)));
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS institutional_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL,
  name TEXT NOT NULL,
  code TEXT,
  category TEXT,
  default_max_marks NUMERIC DEFAULT 100,
  default_passing_marks NUMERIC DEFAULT 33,
  is_elective BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (institution_id, id)
);

CREATE TABLE IF NOT EXISTS institutional_class_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL,
  class_id UUID NOT NULL,
  subject_id UUID NOT NULL,
  teacher_id UUID,
  teacher_name TEXT,
  max_marks NUMERIC DEFAULT 100,
  passing_marks NUMERIC DEFAULT 33,
  periods_per_week INTEGER,
  is_elective BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (institution_id, class_id, subject_id)
);

CREATE TABLE IF NOT EXISTS institutional_staff_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL,
  staff_id UUID NOT NULL,
  subject_id UUID NOT NULL,
  max_periods_per_week INTEGER DEFAULT 30,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (institution_id, staff_id, subject_id)
);

CREATE TABLE IF NOT EXISTS institutional_class_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL,
  class_id UUID NOT NULL,
  student_id UUID NOT NULL,
  academic_year TEXT NOT NULL,
  roll_number TEXT,
  status TEXT DEFAULT 'ACTIVE',
  invited_at TIMESTAMPTZ,
  accepted_at TIMESTAMPTZ,
  fee_amount_due NUMERIC DEFAULT 0,
  fee_amount_paid NUMERIC DEFAULT 0,
  fee_status TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (institution_id, class_id, student_id, academic_year)
);

CREATE TABLE IF NOT EXISTS institutional_fee_structures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL,
  class_id UUID NOT NULL,
  class_grade TEXT NOT NULL,
  academic_year TEXT NOT NULL,
  tuition_fee NUMERIC DEFAULT 0,
  development_fee NUMERIC DEFAULT 0,
  laboratory_fee NUMERIC DEFAULT 0,
  library_fee NUMERIC DEFAULT 0,
  sports_activity_fee NUMERIC DEFAULT 0,
  total_annual_fee NUMERIC DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (institution_id, class_id, academic_year)
);

CREATE TABLE IF NOT EXISTS institutional_fee_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL,
  student_id UUID,
  receipt_number TEXT,
  student_name TEXT,
  class_grade TEXT,
  section TEXT,
  amount_paid NUMERIC DEFAULT 0,
  payment_mode TEXT,
  remarks TEXT,
  transaction_id TEXT,
  status TEXT DEFAULT 'paid',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS institutional_leave_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL,
  applicant_type TEXT NOT NULL,
  applicant_id UUID,
  applicant_code TEXT,
  applicant_name TEXT,
  leave_type TEXT,
  start_date DATE,
  end_date DATE,
  days_count INTEGER,
  reason TEXT,
  status TEXT DEFAULT 'PENDING',
  applied_at TIMESTAMPTZ DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by TEXT,
  remarks TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS institutional_salary_slips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL,
  staff_id UUID NOT NULL,
  billing_month INTEGER NOT NULL,
  billing_year INTEGER NOT NULL,
  basic_pay NUMERIC DEFAULT 0,
  hra NUMERIC DEFAULT 0,
  special_allowance NUMERIC DEFAULT 0,
  pf_deduction NUMERIC DEFAULT 0,
  tax_deduction NUMERIC DEFAULT 0,
  other_deductions NUMERIC DEFAULT 0,
  net_salary NUMERIC DEFAULT 0,
  payment_status TEXT,
  transaction_ref TEXT,
  disbursed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS institutional_study_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL,
  uploaded_by UUID,
  teacher_name TEXT,
  class_grade TEXT,
  section TEXT,
  subject TEXT,
  title TEXT NOT NULL,
  description TEXT,
  file_url TEXT,
  file_name TEXT,
  file_size_bytes BIGINT,
  file_type TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
