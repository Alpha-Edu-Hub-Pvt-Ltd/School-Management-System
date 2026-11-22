import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const start = performance.now();
  try {
    const health = await query(`
      SELECT id, service_name, status, latency_ms, uptime_percentage, last_checked
      FROM platform_system_health
      ORDER BY id ASC;
    `);

    const queryLatency = Math.round(performance.now() - start);

    return NextResponse.json({
      success: true,
      services: health,
      primaryDbPingMs: queryLatency,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'System health check failed' },
      { status: 500 }
    );
  }
}
