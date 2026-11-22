import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  PRESET_USERS,
} from '@/lib/auth/session';
import { UserRole } from '@/lib/auth/rbac';
import { logSecurityEvent } from '@/lib/security/audit';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { role } = body as { role: UserRole };

    if (!role || !PRESET_USERS[role]) {
      return NextResponse.json(
        { success: false, error: `Invalid role request: '${role}'` },
        { status: 400 }
      );
    }

    const targetUser = PRESET_USERS[role];
    const token = await createSessionToken(targetUser);

    // Determine default destination portal for the switched role
    let destinationUrl = '/';
    if (role === 'institution_admin') {
      destinationUrl = '/institution';
    } else if (role === 'faculty') {
      destinationUrl = '/teacher';
    }

    // Security Audit Log (Integrity & Confidentiality)
    await logSecurityEvent({
      actorName: targetUser.name,
      actorEmail: targetUser.email,
      action: 'ROLE_SWITCH_AUTHORIZED',
      entity: 'user_session',
      entityId: targetUser.userId,
      details: `Active role changed to '${role}'. Session context established with CIA token.`,
      severity: 'info',
      ciaPillar: 'INTEGRITY',
      institutionId: targetUser.institutionId,
    });

    const response = NextResponse.json({
      success: true,
      user: targetUser,
      destinationUrl,
    });

    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: token,
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 86400, // 24 hours
    });

    return response;
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to switch role' },
      { status: 500 }
    );
  }
}
