import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const clientIp = extractClientIp(request);
    const rl = await rateLimit({
      prefix: 'rl:onboarding-schedule',
      key: clientIp,
      maxRequests: 6,
      windowSeconds: 600,
      failClosed: false,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Too many consultation scheduling requests. Please try again in ${rl.retryAfterSeconds} seconds.`,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(rl.retryAfterSeconds) },
        }
      );
    }

    const body = await request.json();
    const {
      institution_name,
      contact_name,
      contact_email,
      contact_phone,
      scheduled_date,
      time_slot,
      meeting_platform = 'Google Meet',
      institution_type = 'K-12 School',
      estimated_students,
      notes = '',
    } = body;

    if (!institution_name || !contact_name || !contact_email || !scheduled_date || !time_slot) {
      return NextResponse.json(
        { success: false, error: 'Please provide institution name, contact details, date and time slot.' },
        { status: 400 }
      );
    }

    const meetingLink = `https://meet.google.com/alpha-${Math.random().toString(36).substring(2, 6)}-${Math.random().toString(36).substring(2, 6)}`;

    const result = await query(
      `
      INSERT INTO onboarding_meetings (
        institution_name, contact_name, contact_email, contact_phone,
        scheduled_date, time_slot, meeting_platform, meeting_link,
        institution_type, estimated_students, notes, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'scheduled')
      RETURNING *;
    `,
      [
        institution_name.trim(),
        contact_name.trim(),
        contact_email.toLowerCase().trim(),
        contact_phone?.trim() || null,
        scheduled_date,
        time_slot,
        meeting_platform,
        meetingLink,
        institution_type,
        estimated_students ? parseInt(estimated_students, 10) : null,
        notes?.trim() || null,
      ]
    );

    // Also log to platform activities
    try {
      await query(
        `
        INSERT INTO platform_activities (type, title, description, color)
        VALUES ('demo_scheduled', 'Consultation Meeting Booked', $1, 'indigo');
      `,
        [`${contact_name} from ${institution_name} booked a consultation for ${scheduled_date} at ${time_slot}`]
      );
    } catch {}

    return NextResponse.json({
      success: true,
      meeting: result[0],
      meetingLink,
      message: 'Consultation meeting successfully scheduled! Our team will join you as booked.',
    });
  } catch (err: any) {
    console.error('Error scheduling meeting:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to schedule consultation meeting' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
