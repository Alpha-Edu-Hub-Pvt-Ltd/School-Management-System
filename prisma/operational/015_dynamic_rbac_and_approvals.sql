-- Migration 015: Dynamic RBAC, Departments, Approval Workflows & Atomic Counters
-- Safe, additive, idempotent DDL powering 7-step authorization and multi-role staff workspaces.

-- 1. Departments (per institution)
CREATE TABLE IF NOT EXISTS departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  module_key TEXT,
  head_staff_id UUID REFERENCES institutional_staff(id) ON DELETE SET NULL,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, code)
);

CREATE INDEX IF NOT EXISTS idx_departments_inst_active
  ON departments (institution_id, is_active);

-- 2. Roles (global templates have institution_id NULL; custom school roles set institution_id)
CREATE TABLE IF NOT EXISTS roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID REFERENCES institutions(id) ON DELETE CASCADE,
  department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  workspace_key TEXT NOT NULL DEFAULT 'institution',
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_roles_system_slug
  ON roles (slug)
  WHERE institution_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_roles_inst_slug
  ON roles (institution_id, slug)
  WHERE institution_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_roles_inst_active
  ON roles (institution_id, is_active);

-- 3. Canonical Granular Permissions catalog
CREATE TABLE IF NOT EXISTS permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE, -- e.g. 'finance:approve'
  module_key TEXT NOT NULL,
  action TEXT NOT NULL,      -- view|create|edit|archive|approve|reject|export|print|publish|manage
  description TEXT,
  is_sensitive BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_permissions_module
  ON permissions (module_key);

-- 4. Role -> Permission mappings
CREATE TABLE IF NOT EXISTS role_permissions (
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (role_id, permission_id)
);

-- 5. Staff -> Role assignments (supports multiple roles/departments per employee + class scope)
CREATE TABLE IF NOT EXISTS staff_role_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES institutional_staff(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
  class_scope JSONB NOT NULL DEFAULT '[]'::jsonb, -- optional list of class UUIDs; [] = all in dept
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_by TEXT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, staff_id, role_id)
);

CREATE INDEX IF NOT EXISTS idx_staff_role_assign_lookup
  ON staff_role_assignments (institution_id, staff_id, is_active);

-- 6. Staff-level explicit Allow/Deny overrides (precedence: explicit deny > explicit allow > role > default deny)
CREATE TABLE IF NOT EXISTS staff_permission_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES institutional_staff(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  effect TEXT NOT NULL CHECK (effect IN ('allow', 'deny')),
  reason TEXT,
  granted_by TEXT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, staff_id, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_staff_perm_override_lookup
  ON staff_permission_overrides (institution_id, staff_id);

-- 7. Maker-Checker Approval Workflows (refunds, discounts, payroll, attendance corrections, admission approvals)
CREATE TABLE IF NOT EXISTS approval_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  module_key TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  title TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  requested_by_id TEXT NOT NULL,
  requested_by_name TEXT,
  requested_by_role TEXT,
  reviewed_by_id TEXT,
  reviewed_by_name TEXT,
  decision_note TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_approval_requests_inst_status
  ON approval_requests (institution_id, status, requested_at DESC);

CREATE INDEX IF NOT EXISTS idx_approval_requests_entity
  ON approval_requests (institution_id, entity_type, entity_id);

-- 8. Atomic Per-Institution Sequence Counters (admission numbers, receipts, hall tickets)
CREATE TABLE IF NOT EXISTS institution_counters (
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  counter_key TEXT NOT NULL,
  academic_year TEXT NOT NULL DEFAULT 'global',
  current_value BIGINT NOT NULL DEFAULT 0,
  prefix TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (institution_id, counter_key, academic_year)
);
