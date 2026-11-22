import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
  PRESET_USERS,
} from '@/lib/auth/session';
import { ROLE_PERMISSIONS } from '@/lib/auth/rbac';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    const session = await verifySessionToken(sessionCookie);

    if (!session) {
      // Default to institution_admin for institutional workspace if uninitialized
      const defaultUser = PRESET_USERS.institution_admin;
      return NextResponse.json({
        success: true,
        authenticated: true,
        user: defaultUser,
        permissions: ROLE_PERMISSIONS[defaultUser.role],
      });
    }

    return NextResponse.json({
      success: true,
      authenticated: true,
      user: session,
      permissions: ROLE_PERMISSIONS[session.role],
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
