import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isAuthorizedSuperAdminEmail, isRootOwnerEmail } from '@/lib/auth/superadmin';
import { isAccountDisabled } from '@/lib/auth/account-status';
import { isGoogleOAuthEnabled } from '@/lib/security/feature-gates';
import { issueRefreshToken } from '@/lib/auth/refresh-tokens';
import { Role, type RoleType, type UserSession } from '@/types';
import {
  createSessionToken,
  getRoleDefaultPath,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from '@/lib/session';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface ResolvedDbUser {
  id: string;
  role: RoleType;
  tenantId: string | null;
  firstName: string;
  lastName: string;
}

async function resolveUserByEmail(email: string): Promise<ResolvedDbUser | null> {
  if (isAuthorizedSuperAdminEmail(email)) {
    const isRoot = isRootOwnerEmail(email);
    const normalizedEmail = email.trim().toLowerCase();
    let rows: Array<{ id: string; full_name: string | null; status: string | null }> = [];
    try {
      rows = await query<{ id: string; full_name: string | null; status: string | null }>(
        `SELECT id, full_name, status FROM platform_users WHERE LOWER(TRIM(email)) = $1 LIMIT 1`,
        [normalizedEmail]
      );
    } catch {
      if (!isRoot) return null;
    }

    const existing = rows[0];
    if (existing) {
      const status = String(existing.status || '').trim().toLowerCase();
      if (!isRoot && (isAccountDisabled(status) || !['active', 'invited'].includes(status))) {
        return null;
      }
      if (status === 'invited') {
        await query(
          `UPDATE platform_users SET status = 'active', last_active = NOW(), updated_at = NOW() WHERE id = $1 AND LOWER(COALESCE(status, '')) = 'invited'`,
          [existing.id]
        ).catch(() => {});
      } else {
        await query(
          `UPDATE platform_users SET last_active = NOW() WHERE id = $1`,
          [existing.id]
        ).catch(() => {});
      }
    } else if (!isRoot) {
      // Non-root accounts must have an explicit platform_users row and cannot receive synthetic access.
      return null;
    }

    const parts = String(existing?.full_name || 'Super Admin').trim().split(/\s+/);
    return {
      id: existing?.id || `usr-sa-${normalizedEmail}`,
      role: Role.SUPER_ADMIN,
      tenantId: 'global-platform-superadmin',
      firstName: parts[0] || 'Super',
      lastName: parts.slice(1).join(' ') || 'Admin',
    };
  }

  const platformRows = await query<{
    id: string;
    full_name: string | null;
    role: string;
    status: string;
    institution_id: string | null;
  }>(
    `SELECT id, full_name, role, status, institution_id
     FROM platform_users
     WHERE LOWER(email) = $1 AND LOWER(COALESCE(status, 'active')) = 'active'
     LIMIT 1`,
    [email]
  );

  if (platformRows[0]) {
    const row = platformRows[0];
    const parts = String(row.full_name || 'User').trim().split(/\s+/);
    const upperRole = String(row.role || '').toUpperCase();
    if (upperRole === 'SUPER_ADMIN') return null;
    const mappedRole = Object.values(Role).find((role) => role === upperRole);
    if (!mappedRole) return null;
    return {
      id: row.id,
      role: mappedRole,
      tenantId: row.institution_id,
      firstName: parts[0] || 'User',
      lastName: parts.slice(1).join(' '),
    };
  }

  const instRows = await query<{ id: string; name: string; status: string }>(
    `SELECT id, name, status
     FROM institutions
     WHERE LOWER(contact_email) = $1 AND LOWER(status) = 'active'
     LIMIT 1`,
    [email]
  );

  if (instRows[0]) {
    return {
      id: instRows[0].id,
      role: Role.ADMIN,
      tenantId: instRows[0].id,
      firstName: instRows[0].name || 'Institution',
      lastName: 'Admin',
    };
  }

  const staffRows = await query<{
    id: string;
    full_name: string | null;
    institution_id: string | null;
  }>(
    `SELECT id, full_name, institution_id
     FROM institutional_staff
     WHERE LOWER(email) = $1 AND LOWER(COALESCE(status, 'active')) = 'active'
     LIMIT 1`,
    [email]
  );

  if (staffRows[0]) {
    const parts = String(staffRows[0].full_name || 'Faculty').trim().split(/\s+/);
    return {
      id: staffRows[0].id,
      role: Role.TEACHER,
      tenantId: staffRows[0].institution_id,
      firstName: parts[0] || 'Faculty',
      lastName: parts.slice(1).join(' '),
    };
  }

  return null;
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    let email = (body.email || '').toLowerCase().trim();
    let name = body.name || 'User';
    let avatarUrl = body.avatarUrl || null;
    const idToken = body.id_token || body.credential;

    if (idToken && typeof idToken === 'string') {
      if (!isGoogleOAuthEnabled()) {
        return NextResponse.json(
          {
            success: false,
            code: 'GOOGLE_OAUTH_DISABLED',
            error: 'Google sign-in is temporarily disabled pending staging verification. Please use email and password sign-in.',
          },
          { status: 503 }
        );
      }
      try {
        const tokenRes = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
        );
        if (tokenRes.ok) {
          const tokenData = await tokenRes.json();
          const audience = process.env.GOOGLE_OAUTH_CLIENT_ID;
          if (!audience || tokenData.aud !== audience ||
            (tokenData.email_verified !== true && tokenData.email_verified !== 'true')) {
            return NextResponse.json({ success: false, error: 'Invalid Google credential token.' }, { status: 401 });
          }
          email = (tokenData.email || '').toLowerCase().trim();
          name = tokenData.name || name;
          avatarUrl = tokenData.picture || avatarUrl;
        } else {
          return NextResponse.json(
            { success: false, error: 'Invalid Google credential token.' },
            { status: 401 }
          );
        }
      } catch {
        return NextResponse.json(
          { success: false, error: 'Failed to verify Google credential token.' },
          { status: 401 }
        );
      }
    } else {
      return NextResponse.json(
        { success: false, error: 'Google credential token is required for sign-in.' },
        { status: 401 }
      );
    }

    const dbUser = await resolveUserByEmail(email);

    let userRole: RoleType = Role.STUDENT;
    if (dbUser?.role && Object.values(Role).includes(dbUser.role)) {
      userRole = dbUser.role;
    } else if (process.env.NODE_ENV === 'production' && !dbUser) {
      return NextResponse.json(
        {
          success: false,
          error:
            'No active institutional account found for this Google email. Please contact your school administrator.',
        },
        { status: 403 }
      );
    }

    if (userRole === Role.ADMIN && dbUser?.tenantId) {
      const [institution] = await query<{ must_reset_password: boolean }>(
        'SELECT must_reset_password FROM institutions WHERE id::text = $1;',
        [dbUser.tenantId]
      );
      if (institution?.must_reset_password) {
        return NextResponse.json({ success: false, error: 'Password reset required. Use Forgot Password to continue.' }, { status: 403 });
      }
    }

    if (userRole === Role.STUDENT || userRole === Role.PARENT) {
      return NextResponse.json(
        {
          success: false,
          code: 'STUDENT_APP_ONLY',
          error:
            'The web student dashboard has been retired. Please use the Alpha Edu Hub mobile app to sign in and access your student dashboard.',
        },
        { status: 403 }
      );
    }

    const userId = dbUser?.id || `usr-google-${Date.now()}`;
    // Platform-root identities must not carry an institution tenant claim.
    const tenantId = userRole === Role.SUPER_ADMIN ? null : (dbUser?.tenantId || null);

    const [firstName, ...lastNames] = name.split(' ');
    const userFirstName = dbUser?.firstName || firstName || 'Google';
    const userLastName = dbUser?.lastName || lastNames.join(' ') || 'User';

    const token = await createSessionToken(
      {
        sub: userId,
        tenantId,
        role: userRole,
        email,
        firstName: userFirstName,
        lastName: userLastName,
        mustChangePassword: false,
      },
      '7d'
    );

    const redirectUrl = getRoleDefaultPath(userRole);
    const cookieOptions = getSessionCookieOptions(7 * 24 * 60 * 60);

    const sessionUser: UserSession = {
      userId,
      tenantId,
      role: userRole,
      email,
      firstName: userFirstName,
      lastName: userLastName,
      avatarUrl,
      mustChangePassword: false,
    };

    const response = NextResponse.json({
      success: true,
      user: sessionUser,
      redirectUrl,
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, cookieOptions);

    if (process.env.AUTH_REFRESH_TOKENS_ENABLED === 'true') {
      try {
        const refresh = await issueRefreshToken({
          userId,
          tenantId,
          role: userRole,
          email,
          firstName: userFirstName,
          lastName: userLastName,
          mustChangePassword: false,
        }, {
          userAgent: request.headers.get('user-agent') || undefined,
          ipAddress: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || undefined,
        });
        response.cookies.set('refresh_token', refresh.token, {
          ...getSessionCookieOptions(refresh.maxAgeSeconds),
          sameSite: 'lax',
        });
      } catch (refreshError) {
        console.error('[GOOGLE REFRESH TOKEN ISSUE ERROR]', refreshError);
        return NextResponse.json(
          { success: false, error: 'Secure session storage is temporarily unavailable. Please try again.' },
          { status: 503, headers: { 'Cache-Control': 'no-store' } }
        );
      }
    }

    response.cookies.set('alpha_session', '', {
      ...getSessionCookieOptions(0),
      expires: new Date(0),
    });
    return response;
  } catch (err: unknown) {
    const errMsg = (err as any)?.message || String(err) || 'Google authentication failed.';
    console.error('[GOOGLE AUTH API ERROR]', errMsg, err);
    return NextResponse.json(
      {
        success: false,
        error: errMsg,
      },
      { status: getHttpErrorStatus(err) }
    );
  }
}
