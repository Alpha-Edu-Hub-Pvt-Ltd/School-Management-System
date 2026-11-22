import { NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const startTime = Date.now();
  let dbStatus = 'disconnected';
  let dbLatencyMs = -1;
  let activeTenants = 0;

  try {
    const pool = getDbPool();
    const result = await pool.query('SELECT COUNT(*) as tenant_count FROM institutions');
    dbLatencyMs = Date.now() - startTime;
    dbStatus = 'connected';
    activeTenants = parseInt(result.rows[0]?.tenant_count || '0', 10);
  } catch (error: any) {
    dbStatus = 'error';
    dbLatencyMs = Date.now() - startTime;
    console.error('Health check database error:', error.message);
  }

  const memoryUsage = process.memoryUsage();
  const uptimeSeconds = Math.floor(process.uptime());

  const healthData = {
    status: dbStatus === 'connected' ? 'HEALTHY' : 'DEGRADED',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    uptime: `${Math.floor(uptimeSeconds / 3600)}h ${Math.floor((uptimeSeconds % 3600) / 60)}m ${uptimeSeconds % 60}s`,
    services: {
      database: {
        engine: 'Supabase PostgreSQL (Multi-Tenant)',
        status: dbStatus,
        latencyMs: dbLatencyMs,
        provisionedTenants: activeTenants,
      },
      runtime: {
        platform: process.platform,
        nodeVersion: process.version,
        memory: {
          heapUsedMb: Math.round(memoryUsage.heapUsed / 1024 / 1024),
          heapTotalMb: Math.round(memoryUsage.heapTotal / 1024 / 1024),
          rssMb: Math.round(memoryUsage.rss / 1024 / 1024),
        },
      },
    },
  };

  const httpStatus = dbStatus === 'connected' ? 200 : 503;
  return NextResponse.json(healthData, { status: httpStatus });
}
