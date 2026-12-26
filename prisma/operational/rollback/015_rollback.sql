-- Rollback for 015_dynamic_rbac_and_approvals.sql
-- Drops RBAC, approval workflow, and counter tables in reverse dependency order.

DROP TABLE IF EXISTS institution_counters;
DROP TABLE IF EXISTS approval_requests;
DROP TABLE IF EXISTS staff_permission_overrides;
DROP TABLE IF EXISTS staff_role_assignments;
DROP TABLE IF EXISTS role_permissions;
DROP TABLE IF EXISTS permissions;
DROP TABLE IF EXISTS roles;
DROP TABLE IF EXISTS departments;
