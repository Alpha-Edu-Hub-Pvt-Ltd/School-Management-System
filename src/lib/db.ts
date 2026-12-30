// @ts-ignore
import { Pool } from 'pg';

declare global {
  var __supabaseDbPool: any | undefined;
}

export function getPostgresConnectionOptions(connectionString: string, certificate?: string) {
  const url = new URL(connectionString);
  const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const usesTls = !isLoopback || ['require', 'verify-ca', 'verify-full'].includes(url.searchParams.get('sslmode') ?? '');
  const normalizedCert = certificate ? certificate.replace(/\\n/g, '\n').trim() : undefined;
  // pg lets URL options replace the SSL object. Apply the verified config explicitly.
  for (const key of ['ssl', 'sslmode', 'sslrootcert', 'sslcert', 'sslkey']) url.searchParams.delete(key);
  return {
    connectionString: url.toString(),
    ssl: usesTls ? { rejectUnauthorized: true, ...(normalizedCert ? { ca: normalizedCert } : {}) } : false as const,
  };
}

export function getDbPool(): any {
  if (!globalThis.__supabaseDbPool) {
    const connectionString = (process.env.SUPABASE_DATABASE_URL || process.env.DATABASE_URL || '').trim();

    if (!connectionString) {
      throw new Error('Database connection string not configured');
    }

    const poolMax = Number(process.env.DB_POOL_MAX) || (process.env.NODE_ENV === 'production' ? 8 : 10);
    const isProd = process.env.NODE_ENV === 'production';
    const allowIdleExit = isProd || process.env.NODE_ENV === 'test';
    globalThis.__supabaseDbPool = new Pool({
      ...getPostgresConnectionOptions(connectionString, process.env.DATABASE_CA_CERT),
      max: poolMax,
      min: allowIdleExit ? 0 : 1,
      idleTimeoutMillis: 15000,
      connectionTimeoutMillis: 8000,
      query_timeout: 12000,
      statement_timeout: 12000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      allowExitOnIdle: allowIdleExit,
    });

    globalThis.__supabaseDbPool.on('error', (err: any) => {
      console.error('Unexpected error on idle PostgreSQL connection pool client:', err);
    });
  }

  return globalThis.__supabaseDbPool;
}

export class DatabaseUnavailableError extends Error {
  statusCode = 503;
  code = 'DATABASE_UNAVAILABLE';

  constructor(message = 'Database service is unavailable', cause?: unknown) {
    super(message);
    this.name = 'DatabaseUnavailableError';
    if (cause instanceof Error && cause.stack) {
      this.stack = `${this.name}: ${message}\nCaused by: ${cause.stack}`;
    }
  }
}

const DB_CONNECTION_ERROR_CODES = new Set([
  '28P01', // invalid_password
  '28000', // invalid_authorization_specification
  'ECONNREFUSED',
  'ECONNRESET',
  'EPIPE',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  '57P03', // cannot_connect_now
  '57014', // query_canceled (statement timeout)
  '53300', // too_many_connections
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08006', // connection_failure
  '08P01', // protocol_violation / broken pipe
  'XX000', // Supabase PgBouncer MaxClientsInSessionMode
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
]);

export function isDatabaseConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { name?: string; code?: string; statusCode?: number; message?: string };
  if (err instanceof DatabaseUnavailableError || anyErr.name === 'DatabaseUnavailableError' || anyErr.statusCode === 503) {
    return true;
  }
  if (anyErr.code && DB_CONNECTION_ERROR_CODES.has(anyErr.code)) {
    return true;
  }
  const msg = String(anyErr.message || '').toLowerCase();
  return (
    msg.includes('database connection string not configured') ||
    msg.includes('password authentication failed') ||
    msg.includes('connection terminated') ||
    msg.includes('connection ended unexpectedly') ||
    msg.includes('timeout exceeded when trying to connect') ||
    msg.includes('canceling statement due to statement timeout') ||
    msg.includes('query read timeout') ||
    msg.includes('statement timeout') ||
    msg.includes('connection timeout') ||
    msg.includes('too many clients') ||
    msg.includes('max clients reached') ||
    msg.includes('maxclientsinsessionmode') ||
    msg.includes('remaining connection slots') ||
    msg.includes('client has encountered a connection error') ||
    msg.includes('socket hang up') ||
    msg.includes('econnreset') ||
    msg.includes('econnrefused')
  );
}

export function getHttpErrorStatus(err: unknown, fallback = 500): number {
  if (err instanceof SyntaxError) return 400;
  return isDatabaseConnectionError(err) ? 503 : fallback;
}

/**
 * Compatibility helper for legacy optional-query call sites.
 * Database failures must never be converted into empty or fabricated business data.
 * All query errors propagate to the route's explicit error response.
 */
export function fallbackOnOptionalError<T>(fallback: T): (err: unknown) => T {
  return (err: unknown) => {
    if (isDatabaseConnectionError(err)) {
      throw err;
    }
    const code = (err as { code?: string } | null)?.code;
    if (code === '42P01' || code === '42703') {
      return fallback;
    }
    throw err;
  };
}

export async function checkDbHealth(): Promise<{ ok: boolean; error?: string }> {
  try {
    await getDbPool().query('SELECT 1');
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function query<T = any>(text: string, params?: any[]): Promise<T[]> {
  const result = await getDbPool().query(text, params);
  return result.rows as T[];
}


// Legacy Prisma exports retained solely for compatibility
import { PrismaClient } from '@prisma/client';

// Global PrismaClient singleton for connection reuse
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

globalForPrisma.prisma = prisma;

const GLOBAL_MODELS = new Set(['SubscriptionPlan', 'Tenant', 'RefreshToken']);

function isGlobalModel(model: string): boolean {
  return GLOBAL_MODELS.has(model);
}

/**
 * Creates a tenant-isolated Prisma Client instance.
 * Automatically injects tenantId into query where clauses and mutation payloads
 * across ALL operations: findFirst, findFirstOrThrow, findUnique, findUniqueOrThrow,
 * findMany, count, aggregate, groupBy, create, createMany, update, updateMany,
 * upsert, delete, deleteMany.
 *
 * Excluded global models:
 * - SubscriptionPlan
 * - Tenant (queried globally by Super Admin or domain resolution pipeline)
 * - RefreshToken (user-linked auth session tokens)
 */
export function getTenantDb(tenantId: string) {
  if (!tenantId) {
    throw new Error('Tenant isolation security error: tenantId is required to instantiate tenant client');
  }

  return prisma.$extends({
    name: 'tenant-isolation',
    query: {
      $allModels: {
        async findMany({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async findFirst({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async findFirstOrThrow({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async findUnique({ model, args }) {
          if (isGlobalModel(model)) return (prisma as any)[model].findUnique(args);
          return (prisma as any)[model].findFirst({
            ...args,
            where: { ...(args.where || {}), tenantId },
          });
        },
        async findUniqueOrThrow({ model, args }) {
          if (isGlobalModel(model)) return (prisma as any)[model].findUniqueOrThrow(args);
          return (prisma as any)[model].findFirstOrThrow({
            ...args,
            where: { ...(args.where || {}), tenantId },
          });
        },
        async count({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async aggregate({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async groupBy({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async create({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          (args.data as Record<string, unknown>).tenantId = tenantId;
          return query(args);
        },
        async createMany({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          if (Array.isArray(args.data)) {
            args.data = args.data.map((item) => ({ ...item, tenantId }));
          } else {
            (args.data as Record<string, unknown>).tenantId = tenantId;
          }
          return query(args);
        },
        async update({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async updateMany({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async upsert({ model, args }) {
          if (isGlobalModel(model)) return (prisma as any)[model].upsert(args);
          const include = 'include' in args ? args.include : undefined;
          return prisma.$transaction(async (tx) => {
            const existing = await (tx as any)[model].findFirst({
              where: { ...(args.where || {}), tenantId },
            });
            if (existing) {
              return (tx as any)[model].update({
                where: { id: existing.id },
                data: args.update,
                select: args.select,
                ...(include ? { include } : {}),
              });
            } else {
              return (tx as any)[model].create({
                data: { ...(args.create || {}), tenantId },
                select: args.select,
                ...(include ? { include } : {}),
              });
            }
          });
        },
        async delete({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
        async deleteMany({ model, args, query }) {
          if (isGlobalModel(model)) return query(args);
          args.where = { ...(args.where || {}), tenantId };
          return query(args);
        },
      },
    },
  });
}

export type TenantDbClient = ReturnType<typeof getTenantDb>;

