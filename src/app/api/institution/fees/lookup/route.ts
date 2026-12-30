import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { logInstitutionAudit } from '@/lib/audit';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { getInstitutionRazorpayConfigSummary } from '@/lib/security/payment-secrets';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAccountant: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const rawCardUid = String(body?.card_uid || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9:-]/g, '');
    const identifier = String(body?.identifier || '').trim();
    const dob = String(body?.dob || '').trim();

    let matches: any[] = [];

    if (rawCardUid) {
      matches = await query(
        `SELECT s.id,
                s.student_code,
                s.full_name,
                s.class_grade,
                s.section,
                TO_CHAR(s.dob, 'YYYY-MM-DD') AS dob,
                s.parent_name,
                s.parent_phone,
                s.emergency_contact,
                s.student_email,
                s.parent_email,
                COALESCE(s.fee_status, 'due') AS fee_status,
                COALESCE(s.fee_amount_due, 0)::numeric AS fee_amount_due,
                COALESCE(s.fee_amount_paid, 0)::numeric AS fee_amount_paid,
                COALESCE(NULLIF(TRIM(i.app_display_name), ''), i.name) AS institution_name
         FROM institutional_rfid_cards c
         JOIN institutional_students s
           ON c.holder_type = 'STUDENT' AND c.holder_id = s.id AND s.institution_id = c.institution_id
         JOIN institutions i ON i.id = s.institution_id
         WHERE c.institution_id = $1
           AND c.card_uid = $2
           AND c.status = 'ACTIVE'
           AND s.deleted_at IS NULL
           AND COALESCE(s.status, 'active') = 'active'
         LIMIT 2;`,
        [instId, rawCardUid]
      );

      if (matches.length === 0) {
        return NextResponse.json(
          { success: false, error: `No active student found for NFC/RFID card (${rawCardUid}).` },
          { status: 404 }
        );
      }

      void logInstitutionAudit({
        institutionId: instId,
        actorName: auth.actor.name || auth.actor.email || 'Finance Counter',
        actorEmail: auth.actor.email || 'finance@alphaeduhub.in',
        action: 'RFID_FEE_LOOKUP',
        entity: 'rfid',
        entityId: instId,
        details: `Scanned NFC/RFID card ${rawCardUid} at Fee Counter for ${matches[0].full_name} (${matches[0].student_code}).`,
        severity: 'info',
        prefixInstitutionInDetails: false,
      });
    } else {
      if (!identifier) {
        return NextResponse.json(
          { success: false, error: 'Registration number or email is required.' },
          { status: 400 }
        );
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
        return NextResponse.json(
          { success: false, error: 'Valid Date of Birth (YYYY-MM-DD) is required.' },
          { status: 400 }
        );
      }

      matches = await query(
        `SELECT s.id,
                s.student_code,
                s.full_name,
                s.class_grade,
                s.section,
                TO_CHAR(s.dob, 'YYYY-MM-DD') AS dob,
                s.parent_name,
                s.parent_phone,
                s.emergency_contact,
                s.student_email,
                s.parent_email,
                COALESCE(s.fee_status, 'due') AS fee_status,
                COALESCE(s.fee_amount_due, 0)::numeric AS fee_amount_due,
                COALESCE(s.fee_amount_paid, 0)::numeric AS fee_amount_paid,
                COALESCE(NULLIF(TRIM(i.app_display_name), ''), i.name) AS institution_name
         FROM institutional_students s
         JOIN institutions i ON i.id = s.institution_id
         WHERE s.institution_id = $1
           AND COALESCE(s.status, 'active') = 'active'
           AND (
             LOWER(TRIM(COALESCE(s.student_code, ''))) = LOWER(TRIM($2))
             OR LOWER(TRIM(COALESCE(s.student_email, ''))) = LOWER(TRIM($2))
             OR LOWER(TRIM(COALESCE(s.parent_email, ''))) = LOWER(TRIM($2))
           )
           AND s.dob IS NOT NULL
           AND s.dob::date = $3::date
         LIMIT 2;`,
        [instId, identifier, dob]
      );

      if (matches.length === 0) {
        // Distinguish missing DOB on record vs wrong credentials without exposing any PII
        const missingDob = await query(
          `SELECT 1
           FROM institutional_students s
           WHERE s.institution_id = $1
             AND COALESCE(s.status, 'active') = 'active'
             AND (
               LOWER(TRIM(COALESCE(s.student_code, ''))) = LOWER(TRIM($2))
               OR LOWER(TRIM(COALESCE(s.student_email, ''))) = LOWER(TRIM($2))
               OR LOWER(TRIM(COALESCE(s.parent_email, ''))) = LOWER(TRIM($2))
             )
             AND s.dob IS NULL
           LIMIT 1;`,
          [instId, identifier]
        ).catch(fallbackOnOptionalError([]));

        return NextResponse.json(
          {
            success: false,
            error:
              missingDob.length > 0
                ? 'This student record does not have a Date of Birth saved yet. Please set DOB in Student Profile first.'
                : 'No active student matched that Registration ID / Email and Date of Birth.',
          },
          { status: 404 }
        );
      }

      if (matches.length > 1) {
        return NextResponse.json(
          {
            success: false,
            error: 'Multiple student records matched that email and Date of Birth. Please enter the unique Registration Number.',
          },
          { status: 409 }
        );
      }
    }

    const s = matches[0];
    const gatewaySummary = await getInstitutionRazorpayConfigSummary(instId);

    return NextResponse.json({
      success: true,
      student: {
        id: s.id,
        student_code: s.student_code,
        full_name: s.full_name || '',
        class_grade: s.class_grade || '',
        section: s.section || '',
        dob: s.dob || dob,
        guardian_name: s.parent_name || '',
        mobile_number: s.parent_phone || s.emergency_contact || '',
        receipt_email: s.student_email || s.parent_email || '',
        fee_status: s.fee_status || 'due',
        fee_amount_paid: Number(s.fee_amount_paid || 0),
        fee_amount_due: Number(s.fee_amount_due || 0),
      },
      institutionName: s.institution_name || '',
      razorpay: {
        configured: gatewaySummary.configured,
        enabled: gatewaySummary.configured && gatewaySummary.isEnabled,
        mode: gatewaySummary.mode,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Unable to verify student record.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
