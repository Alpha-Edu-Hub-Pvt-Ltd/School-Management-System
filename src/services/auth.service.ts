import { isAccountDisabled } from '@/lib/auth/account-status';
import { normalizeStaffPortalRole, portalRoleToJwtRole } from '@/lib/auth/portal-roles';
import { parseCampusLoginIdentifier } from '@/lib/campus-login-id';
import { revokeAllUserSessions } from '@/lib/session-revocation';
import { generateRandomPassword } from '@/lib/auth/temporary-password';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { query as queryPg, getDbPool, fallbackOnOptionalError } from '@/lib/db';
import { redis, ensureRedisConnected } from '@/lib/redis';
import { createSessionToken } from '@/lib/jwt';
import { rateLimit } from '@/lib/rate-limit';
import { sendAdminLoginOtpEmail, sendPasswordResetOtpEmail, sendSmsOtp } from '@/lib/email';
import type { LoginInput } from '@/lib/validations/auth';
import type { RoleType, UserSession } from '@/types';

export interface AuthenticationResult {
  success: boolean;
  user?: UserSession;
  token?: string;
  error?: string;
  mustChangePassword?: boolean;
  requiresOtp?: boolean;
  challengeId?: string;
  emailHint?: string;
  role?: RoleType;
  maxAgeSeconds?: number;
}

const BCRYPT_SALT_ROUNDS = 12;
const OTP_TTL_SECONDS = 600;
const MAX_OTP_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_SECONDS = 60;

const memoryOtpStore = new Map<
  string,
  { hash: string; expiresAt: number; attempts: number; data?: Record<string, unknown> }
>();
const memoryCooldownStore = new Map<string, number>();

interface ResolvedAuthAccount {
  kind: 'staff' | 'institution_admin' | 'student';
  id: string;
  tenantId: string;
  tenantName: string;
  email: string;
  deliveryEmail?: string | null;
  phone: string | null;
  firstName: string;
  lastName: string;
  role: RoleType;
  status: string;
  instStatus?: string | null;
  passwordHash: string | null;
  temporaryPassword: string | null;
  mustChangePassword: boolean;
  mustResetPassword?: boolean;
  rawJsonMeta: Record<string, any>;
}

function parseJsonMeta(raw: any): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? raw : {};
}

function mapStaffAuthRow(s: any, cleanFallback: string): ResolvedAuthAccount {
  const acc = parseJsonMeta(s.account_access);
  const parts = String(s.full_name || 'Staff Member').trim().split(/\s+/);
  const resolvedPortalRole = normalizeStaffPortalRole(s.portal_role, s.staff_type, s.designation);
  return {
    kind: 'staff',
    id: s.id,
    tenantId: s.institution_id || '',
    tenantName: s.inst_name || 'Alpha Edu Hub',
    email: acc.login_username || s.email || cleanFallback,
    deliveryEmail: s.email || null,
    phone: s.phone || null,
    firstName: parts[0] || 'Staff',
    lastName: parts.slice(1).join(' ') || 'Member',
    role: portalRoleToJwtRole(resolvedPortalRole),
    status: String(s.status || 'active'),
    instStatus: s.inst_status ?? null,
    passwordHash: acc.password_hash || null,
    temporaryPassword: acc.temporary_password || null,
    mustChangePassword: Boolean(acc.must_change_password),
    rawJsonMeta: acc,
  };
}

function mapStudentAuthRow(stu: any, cleanFallback: string): ResolvedAuthAccount {
  const acc = parseJsonMeta(stu.account_access);
  const parts = String(stu.full_name || 'Student').trim().split(/\s+/);
  return {
    kind: 'student',
    id: stu.id,
    tenantId: stu.institution_id || '',
    tenantName: stu.inst_name || 'Alpha Edu Hub',
    email: acc.login_username || stu.student_email || stu.parent_email || cleanFallback,
    deliveryEmail: stu.student_email || stu.parent_email || null,
    phone: stu.parent_phone || null,
    firstName: parts[0] || 'Student',
    lastName: parts.slice(1).join(' '),
    role: 'STUDENT' as RoleType,
    status: String(stu.status || 'active'),
    instStatus: stu.inst_status ?? null,
    passwordHash: acc.password_hash || null,
    temporaryPassword: acc.temporary_password || null,
    mustChangePassword: Boolean(acc.must_change_password),
    rawJsonMeta: acc,
  };
}

async function resolvePgAuthAccounts(
  identifier: string,
  tenantId?: string | null
): Promise<ResolvedAuthAccount[]> {
  const clean = identifier.toLowerCase().trim();
  const raw = identifier.trim();
  const parsed = parseCampusLoginIdentifier(clean);
  const candidates: ResolvedAuthAccount[] = [];

  // Fast Path: <regNo>@<school_nickname> (no '.' in tag) -> resolve institution first, then O(1) tenant-scoped lookup
  if (parsed.isCampusId && parsed.campusTag) {
    const instMatches = await queryPg<{ id: string }>(
      `SELECT id
       FROM institutions
       WHERE ($2::text IS NULL OR id::text = $2)
         AND (
           LOWER(REGEXP_REPLACE(COALESCE(nickname, ''), '[^a-zA-Z0-9-]', '', 'g')) = $1
           OR (
             COALESCE(TRIM(nickname), '') = ''
             AND LOWER(SUBSTRING(REGEXP_REPLACE(COALESCE(name, ''), '[^a-zA-Z0-9]', '', 'g') FROM 1 FOR 3)) = $1
           )
         );`,
      [parsed.campusTag, tenantId || null]
    );

    if (instMatches.length === 0) {
      return [];
    }

    const instIds = instMatches.map((r) => r.id);
    const [staffRows, stuRows] = await Promise.all([
      queryPg<any>(
        `SELECT s.id, s.staff_code, s.full_name, s.email, s.phone, s.status,
                s.designation, s.staff_type, s.portal_role,
                s.institution_id, s.account_access, COALESCE(i.name, 'Institution') AS inst_name,
                i.status AS inst_status
         FROM institutional_staff s
         LEFT JOIN institutions i ON i.id = s.institution_id
         WHERE s.institution_id = ANY($1::uuid[])
           AND (
             LOWER(TRIM(COALESCE(s.staff_code, ''))) = LOWER($2)
             OR LOWER(TRIM(COALESCE(s.account_access->>'login_username', ''))) = LOWER($3)
           )
         ORDER BY s.updated_at DESC NULLS LAST, s.created_at DESC NULLS LAST;`,
        [instIds, parsed.regCode, clean]
      ),
      queryPg<any>(
        `SELECT s.id, s.student_code, s.full_name, s.student_email, s.parent_email, s.parent_phone,
                s.institution_id, s.account_access, s.status, COALESCE(i.name, 'Institution') AS inst_name,
                i.status AS inst_status
         FROM institutional_students s
         LEFT JOIN institutions i ON i.id = s.institution_id
         WHERE s.deleted_at IS NULL
           AND s.institution_id = ANY($1::uuid[])
           AND (
             LOWER(TRIM(COALESCE(s.student_code, ''))) = LOWER($2)
             OR LOWER(TRIM(COALESCE(s.account_access->>'login_username', ''))) = LOWER($3)
           )
         ORDER BY s.updated_at DESC NULLS LAST, s.created_at DESC NULLS LAST;`,
        [instIds, parsed.regCode, clean]
      ),
    ]);

    for (const s of staffRows) candidates.push(mapStaffAuthRow(s, clean));
    for (const stu of stuRows) candidates.push(mapStudentAuthRow(stu, clean));
    return candidates;
  }

  // Standard Path: Real Google/Email login OR bare registration code — execute all 3 lookups in parallel
  const [staffRows, instRows, stuRows] = await Promise.all([
    queryPg<any>(
      `SELECT s.id, s.staff_code, s.full_name, s.email, s.phone, s.status,
              s.designation, s.staff_type, s.portal_role,
              s.institution_id, s.account_access, COALESCE(i.name, 'Institution') AS inst_name,
              i.status AS inst_status
       FROM institutional_staff s
       LEFT JOIN institutions i ON i.id = s.institution_id
       WHERE ($3::text IS NULL OR s.institution_id::text = $3)
         AND (
           LOWER(TRIM(COALESCE(s.email, ''))) = LOWER($1)
           OR LOWER(TRIM(COALESCE(s.account_access->>'login_username', ''))) = LOWER($1)
           OR LOWER(TRIM(COALESCE(s.staff_code, ''))) = LOWER($2)
           OR LOWER(CONCAT(TRIM(COALESCE(s.staff_code, '')), '@alphaeduhub.in')) = LOWER($1)
           OR LOWER(REPLACE(TRIM(COALESCE(s.account_access->>'login_username', '')), '@alphaeduhub.in', '')) = LOWER($1)
         )
       ORDER BY s.updated_at DESC NULLS LAST, s.created_at DESC NULLS LAST;`,
      [clean, raw, tenantId || null]
    ),
    queryPg<any>(
      `SELECT id, name, domain, contact_email, contact_phone, notes, status, must_reset_password
       FROM institutions
       WHERE ($2::text IS NULL OR id::text = $2)
         AND LOWER(COALESCE(contact_email, '')) = LOWER($1)
       ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST;`,
      [clean, tenantId || null]
    ),
    queryPg<any>(
      `SELECT s.id, s.student_code, s.full_name, s.student_email, s.parent_email, s.parent_phone,
              s.institution_id, s.account_access, s.status, COALESCE(i.name, 'Institution') AS inst_name,
              i.status AS inst_status
       FROM institutional_students s
       LEFT JOIN institutions i ON i.id = s.institution_id
       WHERE s.deleted_at IS NULL AND ($2::text IS NULL OR s.institution_id::text = $2)
         AND (
           LOWER(TRIM(COALESCE(s.student_email, ''))) = LOWER($1)
           OR LOWER(TRIM(COALESCE(s.account_access->>'login_username', ''))) = LOWER($1)
           OR LOWER(TRIM(COALESCE(s.student_code, ''))) = LOWER($1)
           OR LOWER(CONCAT(TRIM(COALESCE(s.student_code, '')), '@alphaeduhub.in')) = LOWER($1)
           OR LOWER(REPLACE(TRIM(COALESCE(s.account_access->>'login_username', '')), '@alphaeduhub.in', '')) = LOWER($1)
         )
       ORDER BY s.updated_at DESC NULLS LAST, s.created_at DESC NULLS LAST;`,
      [clean, tenantId || null]
    ),
  ]);

  for (const s of staffRows) {
    candidates.push(mapStaffAuthRow(s, clean));
  }

  for (const inst of instRows) {
    const notesObj = parseJsonMeta(inst.notes);
    candidates.push({
      kind: 'institution_admin',
      id: inst.id,
      tenantId: inst.id,
      tenantName: inst.name || 'Alpha Edu Hub',
      email: inst.contact_email || clean,
      deliveryEmail: inst.contact_email || null,
      phone: inst.contact_phone || null,
      firstName: inst.name || 'Institution',
      lastName: 'Administrator',
      role: 'ADMIN' as RoleType,
      status: String(inst.status || 'active'),
      passwordHash: notesObj.password_hash || null,
      temporaryPassword: null,
      mustResetPassword: Boolean(inst.must_reset_password),
      mustChangePassword: Boolean(notesObj.must_change_password),
      rawJsonMeta: notesObj,
    });
  }

  for (const stu of stuRows) {
    candidates.push(mapStudentAuthRow(stu, clean));
  }

  return candidates;
}

async function resolvePgAuthAccount(
  identifier: string,
  tenantId?: string | null
): Promise<ResolvedAuthAccount | null> {
  const candidates = await resolvePgAuthAccounts(identifier, tenantId);
  return candidates[0] || null;
}

async function resolvePgAuthAccountById(userId: string): Promise<ResolvedAuthAccount | null> {
  if (!userId) return null;

  const staffRows = await queryPg<any>(
    `SELECT s.id, s.full_name, s.email, s.phone, s.status, s.designation, s.staff_type, s.portal_role, s.institution_id, s.account_access,
            COALESCE(i.name, 'Alpha Edu Hub') AS inst_name
     FROM institutional_staff s
     LEFT JOIN institutions i ON i.id = s.institution_id
     WHERE s.id::text = $1 OR LOWER(COALESCE(s.email, '')) = LOWER($1)
     LIMIT 1;`,
    [userId]
  );

  if (staffRows[0]) {
    const s = staffRows[0];
    const acc = parseJsonMeta(s.account_access);
    const parts = String(s.full_name || 'Staff Member').trim().split(/\s+/);
    const resolvedPortalRole = normalizeStaffPortalRole(s.portal_role, s.staff_type, s.designation);
    return {
      kind: 'staff',
      id: s.id,
      tenantId: s.institution_id || '',
      tenantName: s.inst_name,
      email: acc.login_username || s.email || '',
      phone: s.phone || null,
      firstName: parts[0] || 'Staff',
      lastName: parts.slice(1).join(' '),
      role: portalRoleToJwtRole(resolvedPortalRole),
      status: String(s.status || 'active'),
      passwordHash: acc.password_hash || null,
      temporaryPassword: acc.temporary_password || null,
      mustChangePassword: Boolean(acc.must_change_password),
      rawJsonMeta: acc,
    };
  }

  const instRows = await queryPg<any>(
    `SELECT id, name, contact_email, contact_phone, notes, status, must_reset_password
     FROM institutions
     WHERE id::text = $1 OR LOWER(COALESCE(contact_email, '')) = LOWER($1)
     LIMIT 1;`,
    [userId]
  );

  if (instRows[0]) {
    const inst = instRows[0];
    const notesObj = parseJsonMeta(inst.notes);
    return {
      kind: 'institution_admin',
      id: inst.id,
      tenantId: inst.id,
      tenantName: inst.name || 'Alpha Edu Hub',
      email: inst.contact_email || '',
      phone: inst.contact_phone || null,
      firstName: inst.name || 'Institution',
      lastName: 'Administrator',
      role: 'ADMIN' as RoleType,
      status: String(inst.status || 'active'),
      passwordHash: notesObj.password_hash || null,
      temporaryPassword: null,
      mustResetPassword: Boolean(inst.must_reset_password),
      mustChangePassword: Boolean(notesObj.must_change_password),
      rawJsonMeta: notesObj,
    };
  }

  const stuRows = await queryPg<any>(
    `SELECT s.id, s.full_name, s.student_email, s.parent_email, s.parent_phone, s.status,
            s.institution_id, s.account_access, COALESCE(i.name, 'Alpha Edu Hub') AS inst_name
     FROM institutional_students s
     LEFT JOIN institutions i ON i.id = s.institution_id
     WHERE s.deleted_at IS NULL AND (s.id::text = $1 OR LOWER(COALESCE(s.student_email, '')) = LOWER($1))
     LIMIT 1;`,
    [userId]
  );

  if (stuRows[0]) {
    const stu = stuRows[0];
    const acc = parseJsonMeta(stu.account_access);
    const parts = String(stu.full_name || 'Student').trim().split(/\s+/);
    return {
      kind: 'student',
      id: stu.id,
      tenantId: stu.institution_id || '',
      tenantName: stu.inst_name,
      email: acc.login_username || stu.student_email || stu.parent_email || '',
      phone: stu.parent_phone || null,
      firstName: parts[0] || 'Student',
      lastName: parts.slice(1).join(' '),
      role: 'STUDENT' as RoleType,
      status: String(stu.status || 'active'),
      passwordHash: acc.password_hash || null,
      temporaryPassword: acc.temporary_password || null,
      mustChangePassword: Boolean(acc.must_change_password),
      rawJsonMeta: acc,
    };
  }

  return null;
}

async function writeAuthAuditLog(params: {
  actorName: string;
  actorEmail: string;
  action: string;
  entity: string;
  entityId: string;
  details: string;
  ipAddress?: string;
  severity?: string;
}): Promise<void> {
  await queryPg(
    `INSERT INTO audit_logs (id, actor_name, actor_email, action, entity, entity_id, details, ip_address, severity, created_at)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, NOW());`,
    [
      params.actorName,
      params.actorEmail,
      params.action,
      params.entity,
      params.entityId,
      params.details,
      params.ipAddress || 'unknown',
      params.severity || 'info',
    ]
  ).catch(fallbackOnOptionalError([]));
}

export class AuthService {
  static async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  }

  static async verifyPassword(password: string, hash: string): Promise<boolean> {
    if (!password || !hash) return false;
    try {
      const directMatch = await bcrypt.compare(password, hash);
      if (directMatch) return true;
      const trimmed = password.trim();
      if (trimmed !== password) {
        return await bcrypt.compare(trimmed, hash);
      }
      return false;
    } catch {
      return false;
    }
  }

  static generateSecureTemporaryPassword(): string {
    return generateRandomPassword(12);
  }

  static safeCompareSecret(input: string, expected: string): boolean {
    if (!input || !expected) return false;
    const digest = (val: string) => crypto.createHash('sha256').update(val, 'utf8').digest();
    if (crypto.timingSafeEqual(digest(input), digest(expected))) return true;
    const trimmedInput = input.trim();
    const trimmedExpected = expected.trim();
    if (trimmedInput !== input || trimmedExpected !== expected) {
      return crypto.timingSafeEqual(digest(trimmedInput), digest(trimmedExpected));
    }
    return false;
  }

  static async login(
    input: LoginInput,
    tenantId: string | null,
    metadata?: { ipAddress?: string; userAgent?: string }
  ): Promise<AuthenticationResult> {
    const email = input.email.toLowerCase().trim();
    const rawPassword = input.password;
    const ip = metadata?.ipAddress || 'unknown';

    const rateLimitCheck = await rateLimit({
      prefix: 'rl:login',
      key: `${ip}:${email}`,
      maxRequests: 10,
      windowSeconds: 15 * 60,
      failClosed: process.env.REDIS_FAIL_CLOSED === 'true',
    });

    if (!rateLimitCheck.allowed) {
      return {
        success: false,
        error:
          rateLimitCheck.error ||
          `Too many login attempts from this network. Please wait ${rateLimitCheck.retryAfterSeconds} seconds before retrying.`,
      };
    }

    const candidates = await resolvePgAuthAccounts(input.email, tenantId);

    if (candidates.length === 0) {
      // Constant-time dummy comparison to avoid username enumeration timing side-channel
      await bcrypt.compare(rawPassword, '$2a$10$e80y6jF3Q8ZpXqFmNfAweOXV4O1t9/4B4/K3/l4l6Wn/z1z1z1z1z');
      return {
        success: false,
        error: 'Invalid credentials. Please verify your Email, Campus Login ID, or Registration Number and password.',
      };
    }

    // Reject ambiguous bare-code logins across multiple campuses so we never probe passwords cross-tenant
    if (!input.email.includes('@') && !tenantId) {
      const distinctTenants = new Set(candidates.map((c) => c.tenantId).filter(Boolean));
      if (distinctTenants.size > 1) {
        return {
          success: false,
          error: 'Multiple campuses share this registration number. Please sign in with <regNo>@<school-nickname> or your registered Gmail.',
        };
      }
    }

    let account: ResolvedAuthAccount | null = null;
    for (const candidate of candidates) {
      let matches = false;
      if (
        candidate.temporaryPassword &&
        this.safeCompareSecret(rawPassword, candidate.temporaryPassword)
      ) {
        matches = true;
      }
      if (!matches && candidate.passwordHash) {
        matches = await this.verifyPassword(rawPassword, candidate.passwordHash);
      }
      if (matches) {
        account = candidate;
        break;
      }
    }

    if (!account) {
      const primary = candidates[0];
      void writeAuthAuditLog({
        actorName: `${primary.firstName} ${primary.lastName}`.trim(),
        actorEmail: primary.email,
        action: 'FAILED_LOGIN_ATTEMPT',
        entity: primary.kind,
        entityId: primary.id,
        details: `Failed password verification for ${primary.email}`,
        ipAddress: ip,
        severity: 'warning',
      });

      const errMsg =
        primary.kind === 'institution_admin'
          ? 'Invalid password. Please verify the credentials emailed to your administrator address.'
          : 'Invalid password. Please verify the credentials emailed to your Gmail address.';

      return { success: false, error: errMsg };
    }

    if (account.mustResetPassword) {
      return { success: false, error: 'Password reset required. Use Forgot Password to continue.' };
    }

    if (
      (account.kind === 'institution_admin' && account.status.toLowerCase() === 'archived') ||
      account.instStatus?.toLowerCase() === 'archived'
    ) {
      return {
        success: false,
        error: 'This institution is not functioning anymore. Please contact the support team.',
      };
    }

    if (account.kind === 'institution_admin' && account.status.toLowerCase() !== 'active') {
      return {
        success: false,
        error: `This institution is currently ${account.status}. Please contact the support team.`,
      };
    }

    if (account.kind !== 'institution_admin') {
      if (!account.instStatus) {
        return {
          success: false,
          error: 'Invalid credentials. Please verify your Mobile Number / Email / Roll Number and password.',
        };
      }
      if (account.instStatus.toLowerCase() !== 'active') {
        return {
          success: false,
          error: `This institution is currently ${account.instStatus.toLowerCase()}. Please contact the support team.`,
        };
      }
    }

    if (isAccountDisabled(account.status)) {
      return {
        success: false,
        error: 'This account has been deactivated. Please contact your school administrator.',
      };
    }

    // Require email OTP verification on every Institution Admin credential login
    if (account.role === 'ADMIN') {
      const targetEmail = (account.email || '').trim().toLowerCase();
      if (!targetEmail.includes('@')) {
        return {
          success: false,
          error: 'No valid administrator email is configured for 2FA verification.',
        };
      }

      const otp = String(crypto.randomInt(100000, 1000000));
      const otpHash = await bcrypt.hash(otp, 10);
      const challengeId = crypto.randomUUID();
      const challengeKey = `login_challenge:${challengeId}`;
      const expiresAt = Date.now() + 5 * 60 * 1000;
      const challengeRecord = {
        userId: account.id,
        email: targetEmail,
        role: account.role,
        tenantId: account.tenantId,
        hash: otpHash,
        expiresAt,
        attempts: 0,
      };

      const activeRedis = await ensureRedisConnected().catch(() => null);
      if (activeRedis) {
        try {
          await activeRedis.set(challengeKey, JSON.stringify(challengeRecord), 'EX', 300);
        } catch (rErr) {
          console.warn('[REDIS-WARN] Failed to persist admin login OTP challenge:', rErr);
        }
      }
      memoryOtpStore.set(challengeKey, challengeRecord as unknown as { hash: string; expiresAt: number; attempts: number });

      const emailRes = await sendAdminLoginOtpEmail({
        to: targetEmail,
        otp,
        tenantName: 'Alpha Edu Hub',
        recipientName: `${account.firstName} ${account.lastName}`.trim() || 'Administrator',
      });

      if (!emailRes.success) {
        if (activeRedis) {
          try { await activeRedis.del(challengeKey); } catch {}
        }
        memoryOtpStore.delete(challengeKey);
        return {
          success: false,
          error: 'Unable to deliver verification OTP to your registered email. Please try again.',
        };
      }

      const [localPart, domainPart] = targetEmail.split('@');
      const maskedLocal = localPart.length <= 2
        ? `${localPart[0] || '*'}*`
        : `${localPart.slice(0, 2)}${'*'.repeat(Math.min(4, localPart.length - 2))}`;
      const emailHint = domainPart ? `${maskedLocal}@${domainPart}` : targetEmail;

      return {
        success: true,
        requiresOtp: true,
        challengeId,
        emailHint,
        role: account.role,
      };
    }

    const maxAgeSeconds = 7 * 24 * 60 * 60;
    const token = await createSessionToken(
      {
        sub: account.id,
        tenantId: account.tenantId,
        role: account.role,
        email: account.email,
        firstName: account.firstName,
        lastName: account.lastName,
        mustChangePassword: account.mustChangePassword,
      },
      '7d'
    );

    void writeAuthAuditLog({
      actorName: `${account.firstName} ${account.lastName}`.trim(),
      actorEmail: account.email,
      action: 'USER_LOGIN',
      entity: account.kind,
      entityId: account.id,
      details: `Authenticated ${account.role} session [${account.tenantId}]`,
      ipAddress: ip,
      severity: 'info',
    });

    const sessionUser: UserSession = {
      userId: account.id,
      tenantId: account.tenantId,
      role: account.role,
      email: account.email,
      firstName: account.firstName,
      lastName: account.lastName,
      avatarUrl: null,
      mustChangePassword: account.mustChangePassword,
    };

    return {
      success: true,
      requiresOtp: false,
      user: sessionUser,
      token,
      mustChangePassword: account.mustChangePassword,
      maxAgeSeconds,
    };
  }

  static async verifyLogin2FA(
    challengeId: string,
    otpInput: string,
    metadata?: { ipAddress?: string; userAgent?: string }
  ): Promise<AuthenticationResult> {
    const challengeKey = `login_challenge:${challengeId}`;
    let challenge: {
      userId: string;
      email: string;
      role: string;
      tenantId: string | null;
      hash: string;
      expiresAt: number;
      attempts: number;
    } | null = null;

    const activeRedis = await ensureRedisConnected().catch(() => null);
    if (activeRedis) {
      try {
        const raw = await activeRedis.get(challengeKey);
        if (raw) challenge = JSON.parse(raw);
      } catch (rErr) {
        console.warn('[REDIS-WARN] Failed to read login challenge from Redis:', rErr);
      }
    }

    if (!challenge) {
      const mem = memoryOtpStore.get(challengeKey);
      if (mem && mem.expiresAt > Date.now()) {
        challenge = mem as unknown as typeof challenge;
      }
    }

    if (!challenge || challenge.expiresAt < Date.now()) {
      return {
        success: false,
        error: 'Login session expired or invalid. Please sign in again.',
      };
    }

    if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
      if (activeRedis) {
        try { await activeRedis.del(challengeKey); } catch {}
      }
      memoryOtpStore.delete(challengeKey);
      return {
        success: false,
        error: 'Too many incorrect verification attempts. Please sign in again to request a new code.',
      };
    }

    const isValidOtp = await bcrypt.compare(otpInput, challenge.hash);
    if (!isValidOtp) {
      challenge.attempts += 1;
      if (activeRedis) {
        try {
          const ttl = Math.max(1, Math.floor((challenge.expiresAt - Date.now()) / 1000));
          await activeRedis.set(challengeKey, JSON.stringify(challenge), 'EX', ttl);
        } catch {}
      } else {
        memoryOtpStore.set(challengeKey, challenge as unknown as { hash: string; expiresAt: number; attempts: number });
      }

      return {
        success: false,
        error: `Incorrect verification code. ${MAX_OTP_ATTEMPTS - challenge.attempts} attempts remaining.`,
      };
    }

    if (activeRedis) {
      try { await activeRedis.del(challengeKey); } catch {}
    }
    memoryOtpStore.delete(challengeKey);

    const account = await resolvePgAuthAccountById(challenge.userId);
    if (!account || isAccountDisabled(account.status)) {
      return {
        success: false,
        error: 'User account is inactive or not found.',
      };
    }

    void writeAuthAuditLog({
      actorName: `${account.firstName} ${account.lastName}`.trim(),
      actorEmail: account.email,
      action: 'USER_LOGIN_2FA_SUCCESS',
      entity: account.kind,
      entityId: account.id,
      details: `2FA verification succeeded [${account.tenantId}]`,
      ipAddress: metadata?.ipAddress,
    });

    if (account.mustResetPassword) {
      return { success: false, error: 'Password reset required. Use Forgot Password to continue.' };
    }

    const isTeacher = account.role === 'TEACHER';
    const jwtExpiry = isTeacher ? '24h' : '4h';
    const maxAgeSeconds = isTeacher ? 24 * 60 * 60 : 4 * 60 * 60;

    const token = await createSessionToken(
      {
        sub: account.id,
        tenantId: account.tenantId,
        role: account.role,
        email: account.email,
        firstName: account.firstName,
        lastName: account.lastName,
        mustChangePassword: account.mustChangePassword,
      },
      jwtExpiry
    );

    return {
      success: true,
      requiresOtp: false,
      user: {
        userId: account.id,
        tenantId: account.tenantId,
        role: account.role,
        email: account.email,
        firstName: account.firstName,
        lastName: account.lastName,
        avatarUrl: null,
        mustChangePassword: account.mustChangePassword,
      },
      token,
      mustChangePassword: account.mustChangePassword,
      maxAgeSeconds,
    };
  }

  static async requestPasswordResetOtp(
    email: string,
    tenantId?: string | null
  ): Promise<{ success: boolean; message: string; cooldownSeconds?: number; error?: string }> {
    const normalizedEmail = email.toLowerCase().trim();
    const cooldownKey = `otp_cooldown:${normalizedEmail}`;

    if (redis) {
      try {
        const remainingTtl = await redis.ttl(cooldownKey);
        if (remainingTtl > 0) {
          return {
            success: false,
            message: `Please wait ${remainingTtl} second(s) before requesting another verification code.`,
            cooldownSeconds: remainingTtl,
          };
        }
      } catch {}
    }
    const memCooldownExpires = memoryCooldownStore.get(cooldownKey);
    if (memCooldownExpires && memCooldownExpires > Date.now()) {
      const remainingSeconds = Math.ceil((memCooldownExpires - Date.now()) / 1000);
      return {
        success: false,
        message: `Please wait ${remainingSeconds} second(s) before requesting another verification code.`,
        cooldownSeconds: remainingSeconds,
      };
    }

    const rateLimitCheck = await rateLimit({
      prefix: 'rl:otp-req',
      key: normalizedEmail,
      maxRequests: 3,
      windowSeconds: 15 * 60,
    });

    if (!rateLimitCheck.allowed) {
      return {
        success: false,
        message: `Too many password reset requests. Please wait ${rateLimitCheck.retryAfterSeconds} seconds before requesting another code.`,
        cooldownSeconds: rateLimitCheck.retryAfterSeconds,
      };
    }

    const account = await resolvePgAuthAccount(normalizedEmail, tenantId);
    if (!account || isAccountDisabled(account.status)) {
      return {
        success: true,
        message: 'If an active account exists with this email, a verification code has been dispatched.',
        cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      };
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = await bcrypt.hash(otp, 10);
    const storageKey = `otp:${account.tenantId || 'global'}:${normalizedEmail}`;
    await queryPg(
      `INSERT INTO private.password_reset_otps (storage_key, otp_hash, attempts, expires_at, updated_at)
       VALUES ($1, $2, 0, NOW() + ($3 * INTERVAL '1 second'), NOW())
       ON CONFLICT (storage_key) DO UPDATE
       SET otp_hash = EXCLUDED.otp_hash, attempts = 0, expires_at = EXCLUDED.expires_at, updated_at = NOW();`,
      [storageKey, otpHash, OTP_TTL_SECONDS]
    );
    if (redis) {
      await redis.set(cooldownKey, '1', 'EX', OTP_RESEND_COOLDOWN_SECONDS).catch(() => undefined);
    }
    memoryCooldownStore.set(cooldownKey, Date.now() + OTP_RESEND_COOLDOWN_SECONDS * 1000);

    const recipientEmail =
      account.deliveryEmail && account.deliveryEmail.includes('@')
        ? account.deliveryEmail
        : normalizedEmail;

    const [emailResult, smsResult] = await Promise.allSettled([
      recipientEmail.includes('@') ? sendPasswordResetOtpEmail({
        to: recipientEmail, otp, tenantName: account.tenantName,
        recipientName: `${account.firstName} ${account.lastName}`.trim() || 'User',
      }) : Promise.resolve(null),
      account.phone ? sendSmsOtp({ phone: account.phone, otp, tenantName: account.tenantName }) : Promise.resolve(null),
    ]);
    if (![emailResult, smsResult].some((result) => result.status === 'fulfilled' && result.value?.success)) {
      await queryPg(
        'UPDATE private.password_reset_otps SET expires_at = NOW() WHERE storage_key = $1 AND otp_hash = $2;',
        [storageKey, otpHash]
      );
      console.warn('Password reset code delivery failed.');
    }

    return {
      success: true,
      message: 'If an active account exists with this email, a verification code has been dispatched.',
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    };
  }

  static async verifyOtpAndResetPassword(
    email: string,
    otp: string,
    newPassword: string,
    tenantId?: string | null
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    const normalizedEmail = email.toLowerCase().trim();
    const account = await resolvePgAuthAccount(normalizedEmail, tenantId);

    if (!account || isAccountDisabled(account.status)) {
      return { success: false, error: 'Invalid or expired verification request.' };
    }

    const storageKey = `otp:${account.tenantId || 'global'}:${normalizedEmail}`;
    const [challenge] = await queryPg<{ otp_hash: string; attempts: number }>(
      `SELECT otp_hash, attempts FROM private.password_reset_otps
       WHERE storage_key = $1 AND expires_at > NOW() AND attempts < $2;`,
      [storageKey, MAX_OTP_ATTEMPTS]
    );
    const expired = { success: false, error: 'Verification code is invalid, expired or already used.' };
    if (!challenge) return expired;

    if (!(await bcrypt.compare(otp, challenge.otp_hash))) {
      const [updated] = await queryPg<{ attempts: number }>(
        `UPDATE private.password_reset_otps SET attempts = attempts + 1, updated_at = NOW()
         WHERE storage_key = $1 AND otp_hash = $2 AND expires_at > NOW() AND attempts < $3
         RETURNING attempts;`,
        [storageKey, challenge.otp_hash, MAX_OTP_ATTEMPTS]
      );
      return updated
        ? { success: false, error: `Incorrect verification code. ${MAX_OTP_ATTEMPTS - updated.attempts} attempt(s) remaining.` }
        : expired;
    }

    const newPasswordHash = await this.hashPassword(newPassword);
    const updatedMeta = {
      ...account.rawJsonMeta,
      password_hash: newPasswordHash,
      temporary_password: null,
      must_change_password: false,
      password_updated_at: new Date().toISOString(),
    };
    const client = await getDbPool().connect();
    try {
      await client.query('BEGIN');
      const claim = await client.query(
        `UPDATE private.password_reset_otps SET expires_at = NOW(), updated_at = NOW()
         WHERE storage_key = $1 AND otp_hash = $2 AND expires_at > NOW() AND attempts < $3;`,
        [storageKey, challenge.otp_hash, MAX_OTP_ATTEMPTS]
      );
      if (claim.rowCount !== 1) {
        await client.query('ROLLBACK');
        return expired;
      }
      const accountUpdate = {
        staff: 'UPDATE institutional_staff SET account_access = $1::jsonb, updated_at = NOW() WHERE id = $2',
        institution_admin: 'UPDATE institutions SET notes = $1, must_reset_password = FALSE, updated_at = NOW() WHERE id = $2',
        student: 'UPDATE institutional_students SET account_access = $1::jsonb, updated_at = NOW() WHERE id = $2',
      };
      await client.query(accountUpdate[account.kind], [JSON.stringify(updatedMeta), account.id]);
      await revokeAllUserSessions(account.id, { skipRefreshDb: true });
      if (process.env.AUTH_REFRESH_TOKENS_ENABLED === 'true') {
        await client.query(
          `UPDATE auth_refresh_tokens
           SET revoked_at = COALESCE(revoked_at, NOW())
           WHERE subject_id = $1 AND revoked_at IS NULL;`,
          [account.id]
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }

    void writeAuthAuditLog({
      actorName: `${account.firstName} ${account.lastName}`.trim(),
      actorEmail: account.email,
      action: 'PASSWORD_RESET_SUCCESS',
      entity: account.kind,
      entityId: account.id,
      details: `Password reset via verified OTP [${account.tenantId}]`,
    });

    return {
      success: true,
      message: 'Your password has been successfully reset. You may now sign in with your new credentials.',
    };
  }

  static async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const account = await resolvePgAuthAccountById(userId);
      if (!account || isAccountDisabled(account.status)) {
        return { success: false, error: 'User account not found or deactivated.' };
      }
      if (account.mustResetPassword) {
        return { success: false, error: 'Password reset required. Use Forgot Password to continue.' };
      }

      let matches = false;
      if (
        account.temporaryPassword &&
        this.safeCompareSecret(currentPassword, account.temporaryPassword)
      ) {
        matches = true;
      } else if (account.passwordHash) {
        matches = await this.verifyPassword(currentPassword, account.passwordHash);
      }

      if (!matches) {
        return { success: false, error: 'Current password is incorrect.' };
      }

      const newHash = await this.hashPassword(newPassword);
      await revokeAllUserSessions(account.id);
      const updatedMeta = {
        ...account.rawJsonMeta,
        password_hash: newHash,
        temporary_password: null,
        must_change_password: false,
        password_updated_at: new Date().toISOString(),
      };

      if (account.kind === 'staff') {
        await queryPg(
          `UPDATE institutional_staff SET account_access = $1::jsonb, updated_at = NOW() WHERE id = $2;`,
          [JSON.stringify(updatedMeta), account.id]
        );
      } else if (account.kind === 'institution_admin') {
        await queryPg(
          `UPDATE institutions SET notes = $1, must_reset_password = FALSE, updated_at = NOW() WHERE id = $2;`,
          [JSON.stringify(updatedMeta), account.id]
        );
      } else {
        await queryPg(
          `UPDATE institutional_students SET account_access = $1::jsonb, updated_at = NOW() WHERE id = $2;`,
          [JSON.stringify(updatedMeta), account.id]
        );
      }

      void writeAuthAuditLog({
        actorName: `${account.firstName} ${account.lastName}`.trim(),
        actorEmail: account.email,
        action: 'PASSWORD_CHANGE_SUCCESS',
        entity: account.kind,
        entityId: account.id,
        details: `Password updated for ${account.email}`,
      });

      return { success: true, message: 'Password updated successfully.' };
    } catch (pgErr) {
      console.error('[AUTH-SERVICE-PASSWORD-CHANGE-ERROR]', pgErr);
      return { success: false, error: 'Failed to update password. Please try again.' };
    }
  }
}
