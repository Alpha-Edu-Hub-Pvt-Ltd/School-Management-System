import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { Role, type RoleType } from '@/types';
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

  if (!code) {
    return NextResponse.redirect(new URL('/login?error=oauth_code_missing', origin));
  }

  try {
    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.SUPABASE_URL ||
      'https://yfqklviecoirahttyhul.supabase.co';

    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      'sb_publishable_uv7Xyud3E-01uqlfjnRqTw_IlAYB71-';

    const cookieStore = cookies();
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
      // 1. Authorized Super Admin Security Verification
      let isAuthorizedSuperAdmin = false;

      // Check pre-configured root super admin emails
      const envSuperAdmins = (process.env.SUPERADMIN_GOOGLE_EMAILS || '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
      const knownSuperAdmins = new Set([
        'vikas@alphaeduhub.com',
        'anupamyadav6477@gmail.com',
        'viveksingaraddi@gmail.com',
        'sandeepsl0603@gmail.com',
        'saritamalasamudra@gmail.com',
        'chetankumarsounshi@gmail.com',
        'bilalhyder889@gmail.com',
        'alphaeduhub360@gmail.com',
        ...envSuperAdmins,
      ]);

      if (knownSuperAdmins.has(email)) {
        isAuthorizedSuperAdmin = true;
      }

      // Check Supabase PostgreSQL platform_users table for active super_admin role
      try {
        const { query } = await import('@/lib/db');
        const rows = await query<{ id: string; role: string; status: string }>(
          `SELECT id, role, status FROM platform_users WHERE LOWER(email) = $1 LIMIT 1;`,
          [email]
        );
        if (rows.length > 0 && rows[0].role === 'super_admin' && rows[0].status === 'active') {
          isAuthorizedSuperAdmin = true;
        }
      } catch (dbErr: any) {
        console.warn('Could not query platform_users during auth check:', dbErr.message);
      }

      // Security Block: Reject any unauthorized Google account
      if (!isAuthorizedSuperAdmin) {
        console.warn(`[SECURITY] Blocked unauthorized Google OAuth attempt for Super Admin: ${email}`);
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
          tenantId: 'global-platform-superadmin',
          role: Role.SUPER_ADMIN,
          email,
          firstName: firstName || 'Super',
          lastName: lastNames.join(' ') || 'Admin',
          mustChangePassword: false,
        },
        '7d'
      );

      // 3. Issue institutional-stuct session token (for RoleAuthContext in new-superadmin)
      const { createSessionToken: createAlphaSessionToken } = await import(
        '../../../../../../insititutional-stuct/src/lib/auth/session'
      );
      const alphaToken = await createAlphaSessionToken({
        userId: data.user.id,
        name: fullName,
        email,
        role: 'super_admin',
        issuedAt: Date.now(),
        expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
      });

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

      // Set cookies for both security contexts
      response.cookies.set(SESSION_COOKIE_NAME, sessionToken, getSessionCookieOptions(7 * 24 * 60 * 60));
      response.cookies.set('alpha_session', alphaToken, {
        path: '/',
        maxAge: 7 * 24 * 60 * 60,
        sameSite: 'lax',
        httpOnly: false,
      });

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
