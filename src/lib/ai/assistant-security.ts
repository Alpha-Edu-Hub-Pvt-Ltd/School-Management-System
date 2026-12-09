import { isValidUUID } from '@/lib/tenant';
import type { VerifiedActor } from '@/lib/auth/guards';

export type AiUserRole = 'superadmin' | 'institution_admin' | 'accountant' | 'teacher' | 'student';

export const DISABLED_AI_ACTIONS = new Set([
  'delete_institution',
  'purge_institution',
  'delete_plan',
]);

export const SENSITIVE_AI_ACTIONS = new Set([
  'delete_student',
  'delete_staff',
  'delete_examination',
  'delete_notice',
  'delete_space',
  'clear_schedule',
  'publish_draft_timetable',
  'publish_examination_results',
  'update_fee_status',
  'add_institution',
  'update_institution',
  'change_status',
  'set_capacity',
  'add_plan',
  'update_plan',
]);

export const AI_ROLE_PERMISSIONS: Record<AiUserRole, readonly string[]> = {
  superadmin: [
    'create_examination', 'update_examination', 'delete_examination',
    'submit_marks', 'bulk_enter_marks', 'publish_examination_results',
    'add_student', 'bulk_enrol_students', 'update_student', 'delete_student',
    'add_staff', 'update_staff', 'delete_staff',
    'mark_attendance', 'bulk_mark_attendance',
    'generate_draft_timetable', 'edit_draft_timetable', 'publish_draft_timetable',
    'design_timetable', 'add_schedule', 'update_schedule', 'delete_schedule', 'clear_schedule',
    'configure_academic_sections', 'batch_add_spaces', 'add_space', 'update_space', 'delete_space',
    'create_notice', 'update_notice', 'delete_notice',
    'update_fee_status', 'summarise_data', 'plan_curriculum',
    'add_institution', 'update_institution', 'change_status', 'set_capacity',
    'add_plan', 'update_plan',
  ],
  institution_admin: [
    'create_examination', 'update_examination', 'delete_examination',
    'submit_marks', 'bulk_enter_marks', 'publish_examination_results',
    'add_student', 'bulk_enrol_students', 'update_student', 'delete_student',
    'add_staff', 'update_staff', 'delete_staff',
    'mark_attendance', 'bulk_mark_attendance',
    'generate_draft_timetable', 'edit_draft_timetable', 'publish_draft_timetable',
    'design_timetable', 'add_schedule', 'update_schedule', 'delete_schedule', 'clear_schedule',
    'configure_academic_sections', 'batch_add_spaces', 'add_space', 'update_space', 'delete_space',
    'create_notice', 'update_notice', 'delete_notice',
    'update_fee_status', 'summarise_data', 'plan_curriculum',
  ],
  accountant: [
    'update_fee_status',
    'summarise_data',
  ],
  teacher: [
    'submit_marks', 'bulk_enter_marks',
    'mark_attendance', 'bulk_mark_attendance',
    'add_schedule', 'update_schedule',
    'create_notice',
    'summarise_data', 'plan_curriculum',
  ],
  student: [
    'summarise_data',
  ],
};

export function mapActorToAiRole(actor: Pick<VerifiedActor, 'isSuperAdmin' | 'isInstitutionAdmin' | 'role'>): AiUserRole {
  if (actor.isSuperAdmin) return 'superadmin';
  if (actor.isInstitutionAdmin) return 'institution_admin';
  if (actor.role === 'accountant') return 'accountant';
  if (actor.role === 'faculty') return 'teacher';
  return 'student';
}

export function checkAiActionAuthorization(params: {
  role: AiUserRole;
  actionName: string;
  callerInstId: string | null;
  targetInstId?: string | null;
  confirmed?: boolean;
}): { allowed: true } | { allowed: false; code: string; reason: string; requiresConfirmation?: boolean } {
  const action = String(params.actionName || '').trim();

  if (DISABLED_AI_ACTIONS.has(action)) {
    return {
      allowed: false,
      code: 'ACTION_DISABLED',
      reason: `Permanent deletion action "${action}" is disabled in AI Assistant under data-retention policy.`,
    };
  }

  const roleAllowed = AI_ROLE_PERMISSIONS[params.role] || [];
  if (!roleAllowed.includes(action)) {
    return {
      allowed: false,
      code: 'PERMISSION_DENIED',
      reason: `Permission Denied: Role "${params.role}" is not authorized to execute "${action}".`,
    };
  }

  if (params.role !== 'superadmin') {
    if (!params.callerInstId || !isValidUUID(params.callerInstId)) {
      return {
        allowed: false,
        code: 'TENANT_REQUIRED',
        reason: 'Forbidden: A valid institutional tenant context is required.',
      };
    }

    if (params.targetInstId && params.targetInstId !== params.callerInstId) {
      return {
        allowed: false,
        code: 'TENANT_ISOLATION_BLOCKED',
        reason: 'Tenant Isolation Violation: Cross-institution data modification is strictly prohibited.',
      };
    }
  }

  if (SENSITIVE_AI_ACTIONS.has(action) && params.confirmed !== true) {
    return {
      allowed: false,
      code: 'CONFIRMATION_REQUIRED',
      reason: `Explicit confirmation is required before executing sensitive action "${action}".`,
      requiresConfirmation: true,
    };
  }

  return { allowed: true };
}

/**
 * Strips raw ACTION_JSON markers from untrusted user text to mitigate prompt injection.
 */
export function sanitizeAiMessageContent(content: unknown): string {
  return String(content ?? '')
    .replace(/ACTION_JSON\s*:/gi, '[FILTERED_ACTION_TAG]:')
    .slice(0, 4000);
}
