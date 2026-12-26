import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { Role, type RoleType } from '@/types';
import { isAuthorizedSuperAdminEmail } from '@/lib/auth/superadmin';
import { sanitizeInternalRedirect } from '@/lib/auth/portals';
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

      // 2. Issue Root Next.js session token (for middleware and root routes)
      const sessionToken = await createSessionToken(
        {
          sub: data.user.id,
          tenantId: null,
          role: Role.SUPER_ADMIN,
          email,
          firstName: firstName || 'Super',
          lastName: lastNames.join(' ') || 'Admin',
          mustChangePassword: false,
        },
        '7d'
      );

      // 4. Upsert user into platform_users table in Supabase PostgreSQL
      try {
        const { query } = await import('@/lib/db');
        await query(
          `INSERT INTO platform_users (id, full_name, email, role, avatar_initials, last_active, status)
           VALUES ($1, $2, $3, 'super_admin', $4, NOW(), 'active')
           ON CONFLICT (id) DO UPDATE SET full_name = $2, email = $3, last_active = NOW(), status = 'active';`,
          [
            data.user.id,
            fullName,
            email,
            (fullName || 'SA').slice(0, 2).toUpperCase(),
          ]
        );
      } catch (dbErr: any) {
        console.warn('Could not upsert platform_user from Google OAuth:', dbErr.message);
      }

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
            userId: data.user.id,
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

    // Standard redirect for non-superadmin OAuth users (strictly internal paths only)
    const safeNext = sanitizeInternalRedirect(next) || '/';
    const response = NextResponse.redirect(new URL(safeNext, origin));
    cookiesToSetLater.forEach(({ name, value, options }) => {
      response.cookies.set(name, value, options);
    });
    return response;
  } catch (err: any) {
    console.error('[SUPABASE AUTH CALLBACK ERROR]', err);
    return NextResponse.redirect(new URL('/login?error=auth_internal_error', origin));
  }
}
