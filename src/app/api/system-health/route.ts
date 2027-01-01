import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireSuperAdmin(request, 'audit:read');
  if (!auth.ok) return auth.response;

  const start = performance.now();

  try {
    const health = await query(`
      SELECT id, service_name, status, latency_ms, uptime_percentage, last_checked
      FROM platform_system_health
      ORDER BY id ASC;
    `);

    return NextResponse.json({
      success: true,
      services: health,
      primaryDbPingMs: Math.round(performance.now() - start),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error(
      '[SYSTEM-HEALTH] Unable to read persisted health records:',
      error instanceof Error ? error.message : String(error)
    );

    return NextResponse.json(
      {
        success: false,
        error: 'System health data is currently unavailable.',
        services: null,
        primaryDbPingMs: null,
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
