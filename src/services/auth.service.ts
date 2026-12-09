import { revokeAllUserSessions } from '@/lib/session-revocation';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { query as queryPg, fallbackOnOptionalError } from '@/lib/db';
import { redis } from '@/lib/redis';
import { createSessionToken } from '@/lib/jwt';
import { rateLimit } from '@/lib/rate-limit';
import { sendPasswordResetOtpEmail, sendSmsOtp } from '@/lib/email';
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
  const parts = String(s.full_name || 'Faculty Member').trim().split(/\s+/);
  return {
    kind: 'staff',
    id: s.id,
    tenantId: s.institution_id || '',
    tenantName: s.inst_name || 'Alpha Edu Hub',
    email: acc.login_username || s.email || cleanFallback,
    deliveryEmail: s.email || null,
    phone: s.phone || null,
    firstName: parts[0] || 'Faculty',
    lastName: parts.slice(1).join(' ') || 'Member',
    role: 'TEACHER' as RoleType,
    status: String(s.status || 'active'),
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
  const candidates: ResolvedAuthAccount[] = [];

  // 1. Institutional Staff (Faculty) — match all candidate rows across tenants when tenantId is omitted
  const staffRows = await queryPg<any>(
    `SELECT s.id, s.staff_code, s.full_name, s.email, s.phone, s.status,
            s.institution_id, s.account_access, COALESCE(i.name, 'Institution') AS inst_name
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
  );

  for (const s of staffRows) {
    candidates.push(mapStaffAuthRow(s, clean));
  }

  // 2. Institution Admin
  const instRows = await queryPg<any>(
    `SELECT id, name, domain, contact_email, contact_phone, notes, status, must_reset_password
     FROM institutions
     WHERE ($2::text IS NULL OR id::text = $2)
       AND LOWER(COALESCE(contact_email, '')) = LOWER($1)
     ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST;`,
    [clean, tenantId || null]
  );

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

  // 3. Institutional Student — match all candidate rows across tenants (e.g. multiple campuses using 26101)
  const stuRows = await queryPg<any>(
    `SELECT s.id, s.student_code, s.full_name, s.student_email, s.parent_email, s.parent_phone,
            s.institution_id, s.account_access, s.status, COALESCE(i.name, 'Institution') AS inst_name
     FROM institutional_students s
     LEFT JOIN institutions i ON i.id = s.institution_id
     WHERE ($2::text IS NULL OR s.institution_id::text = $2)
       AND (
         LOWER(TRIM(COALESCE(s.student_email, ''))) = LOWER($1)
         OR LOWER(TRIM(COALESCE(s.account_access->>'login_username', ''))) = LOWER($1)
         OR LOWER(TRIM(COALESCE(s.student_code, ''))) = LOWER($1)
         OR LOWER(CONCAT(TRIM(COALESCE(s.student_code, '')), '@alphaeduhub.in')) = LOWER($1)
         OR LOWER(REPLACE(TRIM(COALESCE(s.account_access->>'login_username', '')), '@alphaeduhub.in', '')) = LOWER($1)
       )
     ORDER BY s.updated_at DESC NULLS LAST, s.created_at DESC NULLS LAST;`,
    [clean, tenantId || null]
  );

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
    `SELECT s.id, s.full_name, s.email, s.phone, s.status, s.institution_id, s.account_access,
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
    const parts = String(s.full_name || 'Faculty').trim().split(/\s+/);
    return {
      kind: 'staff',
      id: s.id,
      tenantId: s.institution_id || '',
      tenantName: s.inst_name,
      email: acc.login_username || s.email || '',
      phone: s.phone || null,
      firstName: parts[0] || 'Faculty',
      lastName: parts.slice(1).join(' '),
      role: 'TEACHER' as RoleType,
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
     WHERE s.id::text = $1 OR LOWER(COALESCE(s.student_email, '')) = LOWER($1)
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
    return 'alphaeduhub@12';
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
        error: 'Invalid credentials. Please verify your Mobile Number / Email / Roll Number and password.',
      };
    }

    let account: ResolvedAuthAccount | null = null;
    for (const candidate of candidates) {
      let matches = false;
      if (
        candidate.temporaryPassword &&
        (rawPassword === candidate.temporaryPassword ||
          rawPassword.trim() === candidate.temporaryPassword.trim())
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

    if (account.kind === 'institution_admin' && account.status.toLowerCase() !== 'active') {
      return {
        success: false,
        error: `Institution account is currently ${account.status}. Please contact the Super Admin for activation.`,
      };
    }

    if (account.status.toLowerCase() === 'inactive' || account.status.toLowerCase() === 'suspended') {
      return {
        success: false,
        error: 'This account has been deactivated. Please contact your school administrator.',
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

    if (redis) {
      try {
        const raw = await redis.get(challengeKey);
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
      if (redis) {
        try { await redis.del(challengeKey); } catch {}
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
      if (redis) {
        try {
          const ttl = Math.max(1, Math.floor((challenge.expiresAt - Date.now()) / 1000));
          await redis.set(challengeKey, JSON.stringify(challenge), 'EX', ttl);
        } catch {}
      } else {
        memoryOtpStore.set(challengeKey, challenge as unknown as { hash: string; expiresAt: number; attempts: number });
      }

      return {
        success: false,
        error: `Incorrect verification code. ${MAX_OTP_ATTEMPTS - challenge.attempts} attempts remaining.`,
      };
    }

    if (redis) {
      try { await redis.del(challengeKey); } catch {}
    }
    memoryOtpStore.delete(challengeKey);

    const account = await resolvePgAuthAccountById(challenge.userId);
    if (!account || account.status.toLowerCase() === 'inactive') {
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
    if (!account || account.status.toLowerCase() === 'inactive') {
      return {
        success: true,
        message: 'If an active account exists with this email, a verification code has been dispatched.',
        cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      };
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = await bcrypt.hash(otp, 10);
    const storageKey = `otp:${account.tenantId || 'global'}:${normalizedEmail}`;
    const attemptsKey = `otp_attempts:${storageKey}`;

    let storedInRedis = false;
    if (redis) {
      try {
        await redis.set(storageKey, otpHash, 'EX', OTP_TTL_SECONDS);
        await redis.set(attemptsKey, '0', 'EX', OTP_TTL_SECONDS);
        await redis.set(cooldownKey, '1', 'EX', OTP_RESEND_COOLDOWN_SECONDS);
        storedInRedis = true;
      } catch (redisErr) {
        console.warn('[REDIS-WARN] Failed to write OTP to Redis:', redisErr instanceof Error ? redisErr.message : String(redisErr));
      }
    }

    if (!storedInRedis) {
      memoryOtpStore.set(storageKey, {
        hash: otpHash,
        expiresAt: Date.now() + OTP_TTL_SECONDS * 1000,
        attempts: 0,
      });
    }
    await queryPg(
      `INSERT INTO private.password_reset_otps (storage_key, otp_hash, attempts, expires_at, updated_at)
       VALUES ($1, $2, 0, NOW() + ($3 * INTERVAL '1 second'), NOW())
       ON CONFLICT (storage_key) DO UPDATE
       SET otp_hash = EXCLUDED.otp_hash, attempts = 0, expires_at = EXCLUDED.expires_at, updated_at = NOW();`,
      [storageKey, otpHash, OTP_TTL_SECONDS]
    ).catch(() => {});
    memoryCooldownStore.set(cooldownKey, Date.now() + OTP_RESEND_COOLDOWN_SECONDS * 1000);

    const recipientEmail =
      account.deliveryEmail && account.deliveryEmail.includes('@')
        ? account.deliveryEmail
        : normalizedEmail;

    if (recipientEmail.includes('@')) {
      await sendPasswordResetOtpEmail({
        to: recipientEmail,
        otp,
        tenantName: account.tenantName || 'Alpha Edu Hub',
        recipientName: `${account.firstName} ${account.lastName}`.trim() || 'User',
      });
    }

    if (account.phone) {
      await sendSmsOtp({
        phone: account.phone,
        otp,
        tenantName: account.tenantName || 'Alpha Edu Hub',
      });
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

    if (!account || account.status.toLowerCase() === 'inactive') {
      return { success: false, error: 'Invalid or expired verification request.' };
    }

    const storageKey = `otp:${account.tenantId || 'global'}:${normalizedEmail}`;
    const attemptsKey = `otp_attempts:${storageKey}`;
    let storedHash: string | null = null;
    let currentAttempts = 0;

    if (redis) {
      try {
        storedHash = await redis.get(storageKey);
        const attemptsStr = await redis.get(attemptsKey);
        currentAttempts = attemptsStr ? parseInt(attemptsStr, 10) : 0;
      } catch {}
    }

    if (!storedHash) {
      const memoryEntry = memoryOtpStore.get(storageKey);
      if (memoryEntry && memoryEntry.expiresAt > Date.now()) {
        storedHash = memoryEntry.hash;
        currentAttempts = memoryEntry.attempts;
      }
    }

    if (!storedHash) {
      const dbOtpRows = await queryPg<{ otp_hash: string; attempts: number }>(
        `SELECT otp_hash, attempts FROM private.password_reset_otps
         WHERE storage_key = $1 AND expires_at > NOW() LIMIT 1;`,
        [storageKey]
      ).catch(() => []);
      if (dbOtpRows[0]?.otp_hash) {
        storedHash = dbOtpRows[0].otp_hash;
        currentAttempts = Number(dbOtpRows[0].attempts || 0);
      }
    }

    if (!storedHash) {
      return { success: false, error: 'Verification code has expired or is invalid. Please request a new code.' };
    }

    if (currentAttempts >= MAX_OTP_ATTEMPTS) {
      if (redis) {
        try {
          await redis.del(storageKey);
          await redis.del(attemptsKey);
        } catch {}
      }
      memoryOtpStore.delete(storageKey);
      await queryPg(`UPDATE private.password_reset_otps SET expires_at = NOW() WHERE storage_key = $1;`, [storageKey]).catch(() => {});
      return {
        success: false,
        error: 'Too many incorrect attempts. This verification code has been invalidated for security. Please request a new code.',
      };
    }

    const isOtpValid = await bcrypt.compare(otp.trim(), storedHash);
    if (!isOtpValid) {
      const newAttempts = currentAttempts + 1;
      if (redis) {
        try { await redis.incr(attemptsKey); } catch {}
      }
      const mem = memoryOtpStore.get(storageKey);
      if (mem) mem.attempts = newAttempts;
      await queryPg(
        `UPDATE private.password_reset_otps SET attempts = $2, updated_at = NOW() WHERE storage_key = $1;`,
        [storageKey, newAttempts]
      ).catch(() => {});
      const remainingAttempts = Math.max(0, MAX_OTP_ATTEMPTS - newAttempts);
      return {
        success: false,
        error: `Incorrect verification code. ${remainingAttempts} attempt(s) remaining before code is locked.`,
      };
    }

    const newPasswordHash = await this.hashPassword(newPassword);
    await revokeAllUserSessions(account.id);
    const updatedMeta = {
      ...account.rawJsonMeta,
      password_hash: newPasswordHash,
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

    if (redis) {
      try {
        await redis.del(storageKey);
        await redis.del(attemptsKey);
      } catch {}
    }
    memoryOtpStore.delete(storageKey);
    await queryPg(`UPDATE private.password_reset_otps SET expires_at = NOW() WHERE storage_key = $1;`, [storageKey]).catch(() => {});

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
      if (!account) {
        return { success: false, error: 'User account not found or deactivated.' };
      }
      if (account.mustResetPassword) {
        return { success: false, error: 'Password reset required. Use Forgot Password to continue.' };
      }

      let matches = false;
      if (
        account.temporaryPassword &&
        (currentPassword === account.temporaryPassword || currentPassword.trim() === account.temporaryPassword.trim())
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
