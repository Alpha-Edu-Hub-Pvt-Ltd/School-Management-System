import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { Role, type RoleType } from '@/types';
import { isAuthorizedSuperAdminEmail } from '@/lib/auth/superadmin';
import { isGoogleOAuthEnabled } from '@/lib/security/feature-gates';
import { issueRefreshToken } from '@/lib/auth/refresh-tokens';
import {
  createSessionToken,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from '@/lib/session';

export const dynamic = 'force-dynamic';

function getPublicOrigin(request: Request): string {
  const forwardedHost = request.headers.get('x-forwarded-host');
  const host = forwardedHost || request.headers.get('host');
  const forwardedProto = request.headers.get('x-forwarded-proto');

  // If host header is present and not localhost/127.0.0.1, use it directly
  if (host && !host.includes('localhost') && !host.includes('127.0.0.1')) {
    const proto = forwardedProto || 'https';
    return `${proto}://${host}`;
  }

  // Allow local development and local `next start` on localhost/127.0.0.1
  if (host && (host.includes('localhost') || host.includes('127.0.0.1')) && !process.env.VERCEL) {
    const proto = forwardedProto || 'http';
    return `${proto}://${host}`;
  }

  // If request.url's hostname is not localhost, use request.url's origin
  try {
    const parsed = new URL(request.url);
    if (!parsed.hostname.includes('localhost') && !parsed.hostname.includes('127.0.0.1')) {
      return parsed.origin;
    }
  } catch {}

  // Production fallback: ALWAYS redirect to live domain, never an internal proxy localhost
  if (
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL ||
    process.env.NEXT_PUBLIC_APP_DOMAIN
  ) {
    const domain = process.env.NEXT_PUBLIC_APP_DOMAIN || 'alphaeduhub.in';
    const cleanDomain = domain.includes('localhost') ? 'alphaeduhub.in' : domain;
    return `https://${cleanDomain}`;
  }

  return 'http://localhost:3000';
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const roleParam = requestUrl.searchParams.get('role');
  const next = requestUrl.searchParams.get('next') || '/new-superadmin';
  const origin = getPublicOrigin(request);

  if (!isGoogleOAuthEnabled()) {
    return NextResponse.redirect(
      new URL(
        `/login?error=${encodeURIComponent('Google OAuth sign-in is temporarily disabled pending verification.')}`,
        origin
      )
    );
  }

  if (!code) {
    return NextResponse.redirect(new URL('/login?error=oauth_code_missing', origin));
  }

  try {
    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.SUPABASE_URL ||
      '';

    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      '';

    if (!supabaseUrl || !supabaseAnonKey) {
      return NextResponse.redirect(new URL('/login?error=supabase_not_configured', origin));
    }

    const cookieStore = await cookies();
    const cookiesToSetLater: Array<{ name: string; value: string; options: any }> = [];

    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach((c) => cookiesToSetLater.push(c));
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {}
        },
      },
    });

    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user) {
      console.error('[SUPABASE CALLBACK ERROR]', error);
      return NextResponse.redirect(
        new URL(`/login?error=${encodeURIComponent(error?.message || 'oauth_exchange_failed')}`, origin)
      );
    }

    const email = (data.user.email || '').toLowerCase().trim();
    const fullName =
      data.user.user_metadata?.full_name ||
      data.user.user_metadata?.name ||
      data.user.email?.split('@')[0] ||
      'Super Admin';
    const [firstName, ...lastNames] = fullName.split(' ');

    // For Super Admin Google Sign-In:
    const isSuperAdminRequest =
      roleParam === 'SUPER_ADMIN' ||
      next.includes('superadmin') ||
      requestUrl.pathname.includes('superadmin');

    if (isSuperAdminRequest) {
      const hasGoogleProvider =
        data.user.app_metadata?.provider === 'google' ||
        (Array.isArray(data.user.app_metadata?.providers) &&
          data.user.app_metadata.providers.includes('google'));

      if (!isAuthorizedSuperAdminEmail(email) || !data.user.email_confirmed_at || !hasGoogleProvider) {
        return NextResponse.redirect(
          new URL(
            `/login?error=${encodeURIComponent(
              `Access denied: Google account "${email}" is not authorized for Super Admin privileges.`
            )}`,
            origin
          )
        );
      }

      // 2. Reconcile platform_users by normalized email BEFORE issuing any tokens.
      //    - Suspended/inactive non-root accounts MUST NOT reactivate through OAuth.
      //    - Pre-invited accounts transition invited -> active while preserving role/scope/permissions.
      //    - Session sub and refresh token subject_id bind to the canonical platform_users.id.
      let canonicalUserId = data.user.id;
      const { isRootOwnerEmail } = await import('@/lib/auth/superadmin');
      const { isAccountDisabled } = await import('@/lib/auth/account-status');
      const { PLATFORM_PERMISSIONS } = await import('@/lib/auth/platform-users');
      const isRoot = isRootOwnerEmail(email);

      try {
        const { query } = await import('@/lib/db');
        const normalizedEmail = email.trim().toLowerCase();
        const existingRows = await query<{ id: string; status: string | null }>(
          `SELECT id, status FROM platform_users WHERE LOWER(TRIM(email)) = $1 LIMIT 1;`,
          [normalizedEmail]
        );
        const existing = existingRows[0];

        if (existing) {
          const existingStatus = String(existing.status || '').trim().toLowerCase();
          if (!isRoot && (isAccountDisabled(existingStatus) || !['active', 'invited'].includes(existingStatus))) {
            return NextResponse.redirect(
              new URL(
                `/login?error=${encodeURIComponent('Access denied: This platform administrator account is suspended or inactive.')}`,
                origin
              )
            );
          }

          canonicalUserId = existing.id;
          await query(
            `UPDATE platform_users
             SET full_name = $2,
                 email = $3,
                 last_active = NOW(),
                 status = CASE WHEN LOWER(COALESCE(status, '')) = 'invited' THEN 'active' ELSE status END,
                 updated_at = NOW()
             WHERE id = $1;`,
            [existing.id, fullName, normalizedEmail]
          );
        } else {
          // Non-root allowlisted users start fail-closed (permissions = []) until a Root Owner assigns permissions.
          const initialPermissions = isRoot ? JSON.stringify(PLATFORM_PERMISSIONS) : '[]';
          const initialScope = isRoot
            ? 'Full Access (All Tenants & Infrastructure)'
            : 'Pending Root Owner Permission Assignment';
          const inserted = await query<{ id: string }>(
            `INSERT INTO platform_users (
               id, full_name, email, role, avatar_initials, access_scope,
               permissions, last_active, status, permissions_initialized_at, updated_at
             )
             VALUES ($1, $2, $3, 'super_admin', $4, $5, $6::jsonb, NOW(), 'active', NOW(), NOW())
             ON CONFLICT (LOWER(TRIM(email))) DO NOTHING
             RETURNING id;`,
            [
              data.user.id,
              fullName,
              normalizedEmail,
              (fullName || 'SA').slice(0, 2).toUpperCase(),
              initialScope,
              initialPermissions,
            ]
          );
          if (inserted[0]?.id) {
            canonicalUserId = inserted[0].id;
          } else {
            const racedRows = await query<{ id: string; status: string | null }>(
              `SELECT id, status FROM platform_users WHERE LOWER(TRIM(email)) = $1 LIMIT 1;`,
              [normalizedEmail]
            );
            const raced = racedRows[0];
            if (!raced && !isRoot) {
              return NextResponse.redirect(
                new URL(
                  `/login?error=${encodeURIComponent('Access denied: Could not verify platform administrator account.')}`,
                  origin
                )
              );
            }
            if (raced) {
              const racedStatus = String(raced.status || '').trim().toLowerCase();
              if (!isRoot && (isAccountDisabled(racedStatus) || !['active', 'invited'].includes(racedStatus))) {
                return NextResponse.redirect(
                  new URL(
                    `/login?error=${encodeURIComponent('Access denied: This platform administrator account is suspended or inactive.')}`,
                    origin
                  )
                );
              }
              canonicalUserId = raced.id;
            }
          }
        }
      } catch (dbErr: any) {
        console.warn('Could not reconcile platform_user from Google OAuth:', dbErr.message);
        if (!isRoot) {
          return NextResponse.redirect(
            new URL(
              `/login?error=${encodeURIComponent('Access denied: Unable to verify platform account status.')}`,
              origin
            )
          );
        }
      }

      // 3. Issue Root Next.js session token bound to canonical platform_users.id
      const sessionToken = await createSessionToken(
        {
          sub: canonicalUserId,
          tenantId: null,
          role: Role.SUPER_ADMIN,
          email,
          firstName: firstName || 'Super',
          lastName: lastNames.join(' ') || 'Admin',
          mustChangePassword: false,
        },
        '7d'
      );

      const response = NextResponse.redirect(new URL('/new-superadmin', origin));

      // Propagate any cookies set by Supabase auth client
      cookiesToSetLater.forEach(({ name, value, options }) => {
        response.cookies.set(name, value, options);
      });

      // The canonical JWT cookie is the only session credential issued to new logins.
      response.cookies.set(SESSION_COOKIE_NAME, sessionToken, getSessionCookieOptions(7 * 24 * 60 * 60));
      response.cookies.set('alpha_session', '', {
        ...getSessionCookieOptions(0),
        expires: new Date(0),
      });

      if (process.env.AUTH_REFRESH_TOKENS_ENABLED === 'true') {
        try {
          const refresh = await issueRefreshToken({
            userId: canonicalUserId,
            tenantId: null,
            role: Role.SUPER_ADMIN,
            email,
            firstName: firstName || 'Super',
            lastName: lastNames.join(' ') || 'Admin',
            mustChangePassword: false,
          });
          response.cookies.set('refresh_token', refresh.token, {
            ...getSessionCookieOptions(refresh.maxAgeSeconds),
            sameSite: 'lax',
          });
        } catch (refreshError) {
          console.error('[SUPER ADMIN REFRESH TOKEN ISSUE ERROR]', refreshError);
          return NextResponse.redirect(
            new URL('/login?error=session_renewal_unavailable', origin)
          );
        }
      }

      return response;
    }

    // Standard redirect for non-superadmin OAuth users
    const response = NextResponse.redirect(new URL(next || '/', origin));
    cookiesToSetLater.forEach(({ name, value, options }) => {
      response.cookies.set(name, value, options);
    });
    return response;
  } catch (err: any) {
    console.error('[SUPABASE AUTH CALLBACK ERROR]', err);
    return NextResponse.redirect(new URL('/login?error=auth_internal_error', origin));
  }
}
