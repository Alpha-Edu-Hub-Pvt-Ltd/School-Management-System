import { NextResponse } from 'next/server';
import { getHttpErrorStatus } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/auth/guards';
import { dispatchInstitutionalPush } from '@/lib/pushNotifications';
import { verifyQStashSignature, type BackgroundJobPayload } from '@/lib/queue/qstash';

export const dynamic = 'force-dynamic';

/**
 * POST /api/jobs/dispatch
 * Signed Upstash QStash background job receiver (or Super Admin manual trigger).
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const hasQStashSig = Boolean(request.headers.get('upstash-signature'));

    if (hasQStashSig) {
      const valid = await verifyQStashSignature(request, rawBody);
      if (!valid) {
        return NextResponse.json({ success: false, error: 'Invalid QStash signature.' }, { status: 401 });
      }
    } else {
      const auth = await requireSuperAdmin(request, 'institutions:manage');
      if (!auth.ok) return auth.response;
    }

    let job: BackgroundJobPayload;
    try {
      job = JSON.parse(rawBody) as BackgroundJobPayload;
    } catch {
      return NextResponse.json({ success: false, error: 'Invalid JSON payload.' }, { status: 400 });
    }

    if (job?.type === 'push_notification' && job.data) {
      const result = await dispatchInstitutionalPush(job.data);
      return NextResponse.json({ success: true, jobType: job.type, result });
    }

    return NextResponse.json({ success: false, error: 'Unsupported background job type.' }, { status: 400 });
  } catch (err: any) {
    console.error('[JOBS_DISPATCH_ERROR]', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Background job execution failed.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
