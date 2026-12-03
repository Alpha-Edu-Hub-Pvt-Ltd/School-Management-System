import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import bcrypt from 'bcryptjs';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { currentPassword, newPassword, confirmPassword, targetType, targetId, email: rawEmail } = body;

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { success: false, error: 'Current password and new password are required.' },
        { status: 400 }
      );
    }

    if (newPassword.length < 6) {
      return NextResponse.json(
        { success: false, error: 'New password must be at least 6 characters long.' },
        { status: 400 }
      );
    }

    if (confirmPassword && newPassword !== confirmPassword) {
      return NextResponse.json(
        { success: false, error: 'New password and confirmation do not match.' },
        { status: 400 }
      );
    }

    if (currentPassword === newPassword) {
      return NextResponse.json(
        { success: false, error: 'New password cannot be identical to the current password.' },
        { status: 400 }
      );
    }

    // 1. Identify context from session cookie
    const sessionCookie = request.cookies?.get ? request.cookies.get(SESSION_COOKIE_NAME)?.value : undefined;
    const session = sessionCookie ? await verifySessionToken(sessionCookie) : null;

    const activeInstCookie = request.cookies?.get ? request.cookies.get('alpha_active_institution_id')?.value : undefined;
    const activeTenantCookie = request.cookies?.get ? request.cookies.get('alpha_active_tenant')?.value : undefined;

    const effectiveId = targetId || (session as any)?.sub || session?.userId || session?.institutionId || activeInstCookie || activeTenantCookie;
    const effectiveEmail = rawEmail || session?.email;
    const effectiveRole = session?.role || targetType;

    const newHash = await bcrypt.hash(newPassword, 12);
    const nowIso = new Date().toISOString();

    // 2. CHECK FACULTY / TEACHER FIRST (if targetType is faculty or role is teacher or email matches staff)
    if (effectiveRole === 'teacher' || targetType === 'faculty' || targetType === 'teacher' || !targetType) {
      let staffQuery = '';
      let staffParams: any[] = [];

      if (effectiveId && effectiveId.length > 10) {
        staffQuery = `SELECT id, staff_code, full_name, email, institution_id, account_access 
                      FROM institutional_staff 
                      WHERE id::text = $1 OR lower(email) = lower($2) OR lower(account_access->>'login_username') = lower($2)
                      LIMIT 1;`;
        staffParams = [effectiveId, effectiveEmail || ''];
      } else if (effectiveEmail) {
        staffQuery = `SELECT id, staff_code, full_name, email, institution_id, account_access 
                      FROM institutional_staff 
                      WHERE lower(email) = lower($1) OR lower(account_access->>'login_username') = lower($1)
                      LIMIT 1;`;
        staffParams = [effectiveEmail];
      }

      if (staffQuery) {
        const staffRows = await query(staffQuery, staffParams);
        if (staffRows.length > 0) {
          const staff = staffRows[0];
          const acc = typeof staff.account_access === 'string'
            ? JSON.parse(staff.account_access)
            : (staff.account_access || {});

          const tempPass = acc.temporary_password;
          const passHash = acc.password_hash;

          let isMatch = false;
          if (tempPass && (currentPassword === tempPass || currentPassword.trim() === tempPass.trim())) {
            isMatch = true;
          } else if (passHash) {
            isMatch = await bcrypt.compare(currentPassword, passHash);
            if (!isMatch && currentPassword.trim() !== currentPassword) {
              isMatch = await bcrypt.compare(currentPassword.trim(), passHash);
            }
          }

          if (isMatch) {
            const updatedAccountAccess = {
              ...acc,
              password_hash: newHash,
              temporary_password: null,
              must_change_password: false,
              password_updated_at: nowIso,
            };

            await query(
              `UPDATE institutional_staff 
               SET account_access = $1, updated_at = NOW() 
               WHERE id = $2;`,
              [JSON.stringify(updatedAccountAccess), staff.id]
            );

            // Audit log
            try {
              await query(
                `INSERT INTO audit_logs (actor_name, actor_email, action, entity, entity_id, details, severity)
                 VALUES ($1, $2, $3, $4, $5, $6, $7);`,
                [
                  staff.full_name || 'Faculty Member',
                  staff.email,
                  'PASSWORD_CHANGED',
                  'Staff Profile',
                  staff.id,
                  'Faculty password updated successfully from teacher portal.',
                  'info',
                ]
              );
            } catch {}

            return NextResponse.json({
              success: true,
              message: 'Your faculty account password has been updated successfully.',
            });
          } else if (targetType === 'faculty' || targetType === 'teacher') {
            return NextResponse.json(
              { success: false, error: 'Current password is incorrect.' },
              { status: 400 }
            );
          }
        }
      }
    }

    // 3. CHECK INSTITUTIONAL ADMIN
    let instQuery = '';
    let instParams: any[] = [];

    if (effectiveId && effectiveId.length > 10) {
      instQuery = `SELECT id, name, domain, contact_email, notes, status 
                   FROM institutions 
                   WHERE id::text = $1 OR lower(contact_email) = lower($2)
                   LIMIT 1;`;
      instParams = [effectiveId, effectiveEmail || ''];
    } else if (effectiveEmail) {
      instQuery = `SELECT id, name, domain, contact_email, notes, status 
                   FROM institutions 
                   WHERE lower(contact_email) = lower($1)
                   LIMIT 1;`;
      instParams = [effectiveEmail];
    }

    if (instQuery) {
      const instRows = await query(instQuery, instParams);
      if (instRows.length > 0) {
        const inst = instRows[0];
        let notesObj: any = {};
        try {
          notesObj = typeof inst.notes === 'string' ? JSON.parse(inst.notes) : (inst.notes || {});
        } catch {}

        const tempPass = notesObj.temporary_password;
        const passHash = notesObj.password_hash;

        let isMatch = false;
        if (tempPass && (currentPassword === tempPass || currentPassword.trim() === tempPass.trim())) {
          isMatch = true;
        } else if (passHash) {
          isMatch = await bcrypt.compare(currentPassword, passHash);
          if (!isMatch && currentPassword.trim() !== currentPassword) {
            isMatch = await bcrypt.compare(currentPassword.trim(), passHash);
          }
        }

        if (isMatch) {
          const updatedNotes = {
            ...notesObj,
            password_hash: newHash,
            temporary_password: null,
            must_change_password: false,
            password_updated_at: nowIso,
          };

          await query(
            `UPDATE institutions 
             SET notes = $1, updated_at = NOW() 
             WHERE id = $2;`,
            [JSON.stringify(updatedNotes), inst.id]
          );

          // Audit log
          try {
            await query(
              `INSERT INTO audit_logs (actor_name, actor_email, action, entity, entity_id, details, severity)
               VALUES ($1, $2, $3, $4, $5, $6, $7);`,
              [
                notesObj.admin_name || `${inst.name} Admin`,
                notesObj.admin_email || inst.contact_email,
                'PASSWORD_CHANGED',
                `Institution: ${inst.name}`,
                inst.id,
                'Institutional administrator password updated successfully.',
                'info',
              ]
            );
          } catch {}

          return NextResponse.json({
            success: true,
            message: 'Institutional administrator password updated successfully.',
          });
        } else {
          return NextResponse.json(
            { success: false, error: 'Current password is incorrect.' },
            { status: 400 }
          );
        }
      }
    }

    return NextResponse.json(
      { success: false, error: 'Account not found or invalid current password.' },
      { status: 404 }
    );
  } catch (error: any) {
    console.error('Error changing password:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update password.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
