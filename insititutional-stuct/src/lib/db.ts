// @ts-ignore
import { Pool } from 'pg';

// Supabase project direct IPv6 address (matches db.yfqklviecoirahttyhul.supabase.co)
const SUPABASE_IPV6_HOST = '2406:da14:1772:ea00:18d3:54d6:ede:f87f';

declare global {
  // eslint-disable-next-line no-var
  var __supabaseDbPool: any | undefined;
}

export function getDbPool(): any {
  if (!globalThis.__supabaseDbPool) {
    let connectionString =
      process.env.SUPABASE_DATABASE_URL ||
      (process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('localhost') && !process.env.DATABASE_URL.includes('127.0.0.1')
        ? process.env.DATABASE_URL
        : null) ||
      'postgresql://postgres:anu0110W%40%21%21@[2406:da14:1772:ea00:18d3:54d6:ede:f87f]:5432/postgres';

    // Fix host if it's pointing to the IPv6-only hostname without bracket format
    if (connectionString && connectionString.includes('db.yfqklviecoirahttyhul.supabase.co')) {
      connectionString = connectionString.replace(
        'db.yfqklviecoirahttyhul.supabase.co',
        `[${SUPABASE_IPV6_HOST}]`
      );
    }

    if (connectionString) {
      globalThis.__supabaseDbPool = new Pool({
        connectionString,
        ssl: {
          rejectUnauthorized: false,
        },
        max: 15,
        min: 2,
        idleTimeoutMillis: 120000,
        connectionTimeoutMillis: 5000,
      });
    } else {
      let host = process.env.DB_HOST || SUPABASE_IPV6_HOST;
      if (host.includes('db.yfqklviecoirahttyhul.supabase.co')) {
        host = SUPABASE_IPV6_HOST;
      }
      globalThis.__supabaseDbPool = new Pool({
        host,
        port: parseInt(process.env.DB_PORT || '5432', 10),
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || 'anu0110W@!!',
        database: process.env.DB_NAME || 'postgres',
        ssl: {
          rejectUnauthorized: false,
        },
        max: 15,
        min: 2,
        idleTimeoutMillis: 120000,
        connectionTimeoutMillis: 5000,
      });
    }

    globalThis.__supabaseDbPool.on('error', (err: any) => {
      console.error('Unexpected error on idle PostgreSQL connection pool client:', err);
    });

    // Non-blocking background warm-up to eliminate cold-start TCP/TLS latency
    try {
      globalThis.__supabaseDbPool.query('SELECT 1').catch(() => {});
    } catch {}
  }

  return globalThis.__supabaseDbPool;
}

export async function query<T = any>(text: string, params?: any[]): Promise<T[]> {
  const p = getDbPool();
  const result = await p.query(text, params);
  return result.rows as T[];
}

