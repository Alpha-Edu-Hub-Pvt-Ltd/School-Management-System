import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { requireRootOwner } from '@/lib/auth/guards';
import { isValidUUID } from '@/lib/tenant';
import { logSecurityEvent } from '@/lib/security/audit';
import {
  getInstitutionRazorpayConfigSummary,
  upsertInstitutionRazorpaySecrets,
  removeInstitutionRazorpaySecrets,
} from '@/lib/security/payment-secrets';

export const dynamic = 'force-dynamic';

function buildWebhookUrl(request: Request, institutionId: string): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured && !configured.includes('localhost')) {
    return `${configured.replace(/\/+$/, '')}/api/webhooks/razorpay/${institutionId}`;
  }
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || 'alphaeduhub.in';
  const proto = host.includes('localhost') || host.includes('127.0.0.1') ? 'http' : 'https';
  return `${proto}://${host}/api/webhooks/razorpay/${institutionId}`;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRootOwner(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    if (!isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid institution UUID is required.' }, { status: 400 });
    }

    const summary = await getInstitutionRazorpayConfigSummary(id);
    return NextResponse.json({
      success: true,
      paymentGateway: {
        ...summary,
        webhookUrl: buildWebhookUrl(request, id),
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: 'Failed to inspect payment gateway configuration.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRootOwner(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    if (!isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid institution UUID is required.' }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid JSON payload.' }, { status: 400 });
    }

    const instRows = await query<{ id: string; name: string }>(
      `SELECT id::text, name FROM public.institutions WHERE id = $1::uuid LIMIT 1;`,
      [id]
    );
    if (!instRows[0]) {
      return NextResponse.json({ success: false, error: 'Institution not found.' }, { status: 404 });
    }

    const keyId = String(body.key_id || '').trim();
    const keySecret = body.key_secret !== undefined ? String(body.key_secret || '').trim() : '';
    const webhookSecret = body.webhook_secret !== undefined ? String(body.webhook_secret || '').trim() : undefined;
    const isEnabled = body.is_enabled !== false;
    const shouldVerify = body.verify_with_razorpay !== false;

    if (!/^rzp_(live|test)_[A-Za-z0-9]+$/.test(keyId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid Razorpay Key ID format. Expected rzp_live_... or rzp_test_...' },
        { status: 400 }
      );
    }

    if (shouldVerify && keySecret) {
      const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const probeRes = await fetch('https://api.razorpay.com/v1/payments?count=1', {
        method: 'GET',
        headers: { Authorization: `Basic ${authHeader}` },
      }).catch(() => null);

      if (!probeRes) {
        return NextResponse.json(
          { success: false, error: 'Unable to reach Razorpay API to verify these credentials.' },
          { status: 502 }
        );
      }
      if (probeRes.status === 401) {
        return NextResponse.json(
          { success: false, error: 'Razorpay rejected this Key ID and Key Secret combination (401 Unauthorized).' },
          { status: 400 }
        );
      }
      if (!probeRes.ok) {
        return NextResponse.json(
          { success: false, error: `Razorpay credential verification failed with HTTP ${probeRes.status}.` },
          { status: 400 }
        );
      }
    }

    const updated = await upsertInstitutionRazorpaySecrets({
      institutionId: id,
      keyId,
      keySecret: keySecret || null,
      webhookSecret,
      isEnabled,
      updatedBy: auth.actor.email || 'superadmin',
    });

    invalidateCache(`api_inst_profile_public_${id}`);
    invalidateCache(`api_inst_profile_root_${id}`);

    await logSecurityEvent({
      actorName: auth.actor.name || 'Super Administrator',
      actorEmail: auth.actor.email || 'superadmin@alphaeduhub.in',
      action: 'INSTITUTION_RAZORPAY_CONFIGURED',
      entity: `Institution: ${instRows[0].name}`,
      entityId: id,
      details: `Configured encrypted Razorpay gateway (${updated.mode.toUpperCase()}, enabled=${updated.isEnabled}) for ${instRows[0].name}`,
      ciaPillar: 'CONFIDENTIALITY',
      severity: 'info',
      institutionId: id,
    }).catch(fallbackOnOptionalError(undefined));

    return NextResponse.json({
      success: true,
      message: `Razorpay ${updated.mode === 'test' ? 'Test' : 'Live'} gateway saved securely for ${instRows[0].name}.`,
      paymentGateway: {
        ...updated,
        webhookUrl: buildWebhookUrl(request, id),
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update Razorpay configuration.';
    const status = message.includes('required') ? 400 : getHttpErrorStatus(err);
    return NextResponse.json({ success: false, error: message }, { status });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRootOwner(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    if (!isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid institution UUID is required.' }, { status: 400 });
    }

    await removeInstitutionRazorpaySecrets(id);
    invalidateCache(`api_inst_profile_public_${id}`);
    invalidateCache(`api_inst_profile_root_${id}`);

    await logSecurityEvent({
      actorName: auth.actor.name || 'Super Administrator',
      actorEmail: auth.actor.email || 'superadmin@alphaeduhub.in',
      action: 'INSTITUTION_RAZORPAY_REMOVED',
      entity: 'private.institutional_payment_secrets',
      entityId: id,
      details: `Removed per-institution Razorpay keys for tenant ${id}`,
      ciaPillar: 'CONFIDENTIALITY',
      severity: 'warning',
      institutionId: id,
    }).catch(fallbackOnOptionalError(undefined));

    return NextResponse.json({
      success: true,
      message: 'Institution Razorpay gateway configuration removed.',
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: 'Failed to remove Razorpay configuration.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
