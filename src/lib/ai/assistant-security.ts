import crypto from 'node:crypto';
import { isValidUUID } from '@/lib/tenant';
import { requireSigningSecret } from '@/lib/auth/signing-secret';
import { ensureRedisConnected } from '@/lib/redis';
import type { VerifiedActor } from '@/lib/auth/guards';

export type AiUserRole =
  | 'superadmin'
  | 'institution_admin'
  | 'accountant'
  | 'admissions'
  | 'exam_controller'
  | 'teacher'
  | 'student';

// Tracks single-use confirmation nonces in-memory (and via Redis when available) to prevent replay
const usedConfirmationNonces = new Map<string, number>();

export function resetUsedConfirmationNonces(): void {
  usedConfirmationNonces.clear();
}

function stableParamsHash(params: Record<string, any> | undefined): string {
  const entries = Object.entries(params || {})
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return crypto.createHash('sha256').update(JSON.stringify(entries)).digest('hex').slice(0, 24);
}

export function issueAiConfirmationToken(input: {
  userId: string;
  tenantId: string | null;
  actionName: string;
  params?: Record<string, any>;
  ttlMs?: number;
}): string {
  const payload = {
    uid: input.userId,
    tid: input.tenantId || '',
    act: input.actionName,
    ph: stableParamsHash(input.params),
    nonce: crypto.randomUUID(),
    exp: Date.now() + (input.ttlMs ?? 5 * 60 * 1000),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', requireSigningSecret('SESSION_SECRET'))
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAiConfirmationToken(
  token: unknown,
  expected: {
    userId: string;
    tenantId: string | null;
    actionName: string;
    params?: Record<string, any>;
  }
): { valid: true } | { valid: false; reason: string } {
  if (typeof token !== 'string' || !token.includes('.')) {
    return { valid: false, reason: 'Signed server confirmation token is required for sensitive actions.' };
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return { valid: false, reason: 'Malformed confirmation token.' };
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', requireSigningSecret('SESSION_SECRET'))
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(providedSig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: 'Invalid confirmation token signature.' };
  }

  let parsed: { uid: string; tid: string; act: string; ph: string; nonce: string; exp: number };
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return { valid: false, reason: 'Invalid confirmation token payload.' };
  }

  if (!parsed.exp || Date.now() > parsed.exp) {
    return { valid: false, reason: 'Confirmation token has expired. Please request a fresh confirmation.' };
  }

  if (
    parsed.uid !== expected.userId ||
    parsed.tid !== (expected.tenantId || '') ||
    parsed.act !== expected.actionName ||
    parsed.ph !== stableParamsHash(expected.params)
  ) {
    return { valid: false, reason: 'Confirmation token does not match the authenticated actor, tenant, or action parameters.' };
  }

  // Prune expired nonces and enforce single-use replay protection
  const now = Date.now();
  for (const [n, exp] of Array.from(usedConfirmationNonces.entries())) {
    if (exp <= now) usedConfirmationNonces.delete(n);
  }
  if (usedConfirmationNonces.has(parsed.nonce)) {
    return { valid: false, reason: 'Confirmation token has already been used (replay rejected).' };
  }
  usedConfirmationNonces.set(parsed.nonce, parsed.exp);

  return { valid: true };
}

function extractVerifiedNonceInfo(token: unknown): { nonce: string; exp: number } | null {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  try {
    const parsed = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString('utf8'));
    if (typeof parsed?.nonce === 'string' && typeof parsed?.exp === 'number') {
      return { nonce: parsed.nonce, exp: parsed.exp };
    }
  } catch {}
  return null;
}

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
  admissions: [
    'add_student',
    'bulk_enrol_students',
    'update_student',
    'summarise_data',
  ],
  exam_controller: [
    'create_examination',
    'update_examination',
    'submit_marks',
    'bulk_enter_marks',
    'publish_examination_results',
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
  if (actor.role === 'accountant' || actor.role === 'finance') return 'accountant';
  if (actor.role === 'admissions') return 'admissions';
  if (actor.role === 'exam_controller') return 'exam_controller';
  if (actor.role === 'faculty') return 'teacher';
  return 'student';
}

export function checkAiActionAuthorization(params: {
  role: AiUserRole;
  userId?: string;
  actionName: string;
  actionParams?: Record<string, any>;
  callerInstId: string | null;
  targetInstId?: string | null;
  confirmationToken?: unknown;
}):
  | { allowed: true }
  | { allowed: false; code: string; reason: string; requiresConfirmation?: boolean; confirmationToken?: string } {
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

  if (SENSITIVE_AI_ACTIONS.has(action)) {
    if (!params.userId) {
      return {
        allowed: false,
        code: 'CONFIRMATION_REQUIRED',
        reason: `Explicit confirmation is required before executing sensitive action "${action}".`,
        requiresConfirmation: true,
      };
    }

    if (!params.confirmationToken) {
      const token = issueAiConfirmationToken({
        userId: params.userId,
        tenantId: params.callerInstId,
        actionName: action,
        params: params.actionParams,
      });
      return {
        allowed: false,
        code: 'CONFIRMATION_REQUIRED',
        reason: `Explicit signed confirmation is required before executing sensitive action "${action}".`,
        requiresConfirmation: true,
        confirmationToken: token,
      };
    }

    const verified = verifyAiConfirmationToken(params.confirmationToken, {
      userId: params.userId,
      tenantId: params.callerInstId,
      actionName: action,
      params: params.actionParams,
    });
    if (!verified.valid) {
      return {
        allowed: false,
        code: 'INVALID_CONFIRMATION',
        reason: verified.reason,
      };
    }
  }

  return { allowed: true };
}

/**
 * Distributed confirmation guard that atomically claims the confirmation nonce
 * in Redis (`SET ... PX ... NX`) when REDIS_URL is configured, preventing replay across instances.
 */
export async function checkAiActionAuthorizationDistributed(params: {
  role: AiUserRole;
  userId?: string;
  actionName: string;
  actionParams?: Record<string, any>;
  callerInstId: string | null;
  targetInstId?: string | null;
  confirmationToken?: unknown;
}): Promise<
  | { allowed: true }
  | { allowed: false; code: string; reason: string; requiresConfirmation?: boolean; confirmationToken?: string }
> {
  const decision = checkAiActionAuthorization(params);
  if (!decision.allowed) return decision;

  const action = String(params.actionName || '').trim();
  if (!SENSITIVE_AI_ACTIONS.has(action) || !process.env.REDIS_URL) {
    return decision;
  }

  const nonceInfo = extractVerifiedNonceInfo(params.confirmationToken);
  if (!nonceInfo) {
    return {
      allowed: false,
      code: 'INVALID_CONFIRMATION',
      reason: 'Missing confirmation nonce payload.',
    };
  }

  const ttlMs = Math.max(1000, nonceInfo.exp - Date.now());
  try {
    const client = await ensureRedisConnected();
    if (!client) {
      if (process.env.REDIS_FAIL_CLOSED === 'true') {
        return {
          allowed: false,
          code: 'CONFIRMATION_STORE_UNAVAILABLE',
          reason: 'Unable to verify single-use confirmation token right now. Please retry.',
        };
      }
      return { allowed: true };
    }
    const claimed = await client.set(`ai:confirm:nonce:${nonceInfo.nonce}`, '1', 'PX', ttlMs, 'NX');
    if (claimed !== 'OK') {
      return {
        allowed: false,
        code: 'INVALID_CONFIRMATION',
        reason: 'Confirmation token has already been used (distributed replay rejected).',
      };
    }
  } catch (err) {
    if (process.env.REDIS_FAIL_CLOSED === 'true') {
      console.error('[AI CONFIRMATION REDIS ERROR]:', err);
      return {
        allowed: false,
        code: 'CONFIRMATION_STORE_UNAVAILABLE',
        reason: 'Unable to verify single-use confirmation token right now. Please retry.',
      };
    }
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
