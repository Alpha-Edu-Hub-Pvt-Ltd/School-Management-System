# Vercel + Supabase + Cloudflare Infrastructure Audit

**Date:** 2026-12-13  
**Audited ref:** `main` at `46249c7ccf1f7a448299bc00b8754ba0e872e48a`  
**Working branch:** `infrastructure/vercel-cloudflare-audit`  
**Decision:** Vercel for the Next.js application; Supabase for PostgreSQL/auth/data services; introduce Cloudflare capabilities incrementally.

## Executive summary

The repository is a Node-oriented Next.js application. Vercel is the lower-risk initial host. Do not migrate the complete application to Cloudflare Workers as part of this phase. Keep background processing in a separate long-running worker service. Cloudflare should initially be limited to independently useful services (for example DNS, Turnstile or R2) after the domain and storage requirements are verified.

This is a source/configuration audit, not a live production deployment verification. No production secrets, DNS records, Supabase schema, or Vercel project settings were changed.

## Findings

### 1. Application runtime — Vercel recommended

Evidence:
- Next.js 16 / React 19 application with Node-oriented dependencies: `pg`, Prisma, `ioredis`, BullMQ, Nodemailer, Razorpay, bcryptjs and Groq SDK.
- `next.config.js` explicitly externalizes server packages including Prisma, ioredis, BullMQ, Razorpay and pg.
- `src/lib/db.ts` creates a Node `pg.Pool` and a Prisma client singleton.
- `src/workers/notification.worker.ts` uses BullMQ Worker and Node process signal handlers.

Recommendation:
- Deploy the web application to Vercel using its standard Next.js framework detection and Node.js runtime.
- Do not add Cloudflare Workers/OpenNext/vinext deployment configuration to the main application now.
- Keep any future Cloudflare Worker limited to a standalone, compatibility-tested service.

### 2. Background jobs — separate worker deployment required

Evidence:
- `package.json` exposes `npm run worker`.
- `src/workers/notification.worker.ts` starts a persistent BullMQ worker and handles SIGINT/SIGTERM.
- Queue and worker use Redis through `src/lib/queue.ts` and `src/lib/redis.ts`.

Risk:
- A persistent BullMQ worker is not a normal Vercel request handler. It should not be expected to remain running inside a serverless function.
- The repository currently does not define a worker deployment target or worker-specific deployment instructions.

Recommendation:
- Run `npm run worker` as a separate Node.js worker service with the same compatible release artifact and separately scoped environment variables.
- Keep Redis/Upstash as the queue transport in the first release.
- Do not replace BullMQ with Cloudflare Queues until retry, ordering, deduplication, scheduling, failure handling and operational semantics have been deliberately migrated and tested.

### 3. Database connections — high-priority configuration review

Evidence:
- `src/lib/db.ts` sets `pg.Pool.max = 20` per Node process and also creates a PrismaClient singleton.
- Both clients can create independent connection pools.
- `.env.example` points `DATABASE_URL` and `SUPABASE_DATABASE_URL` at the Supabase transaction pooler on port 6543, while `DIRECT_URL` is shown on pooler port 5432.

Risk:
- With serverless scaling, each active Node process can have its own pool. A max of 20 per process can multiply across instances, before accounting for Prisma's pool.
- The example's `DIRECT_URL` is not clearly a direct database connection URL; its hostname and pooler mode must be verified against the actual Supabase connection details.

Recommendation:
- Before production traffic, use a conservative, explicitly sized `pg` pool for Vercel functions and validate total possible connections against the Supabase plan limit.
- Decide whether the application should use one database client or two. Remove unused duplicate pools where practical.
- Set `DATABASE_URL` to the supported pooled connection for the application's Prisma/runtime needs and `DIRECT_URL` to the direct database endpoint or a specifically supported session-pooler connection for migrations. Confirm exact URLs from Supabase; never infer them from the template.
- Do not enable Cloudflare Hyperdrive for a Vercel-hosted app; it is relevant only if database traffic originates from Cloudflare Workers.

### 4. Public health endpoint — security hardening recommended

Evidence:
- `src/middleware.ts` treats `/api/health(.*)` as public.
- `src/app/api/health/route.ts` returns database tenant count, uptime, environment, Node version, platform and process memory measurements.
- `src/app/api/health/ready/route.ts` returns a more limited readiness status and dependency check states.
- Existing `docs/RELEASE_CANDIDATE_REPORT.md` describes the old `/api/health` response as minimal, which no longer matches the current route implementation.

Recommendation:
- Reduce the public liveness response to an opaque status and timestamp.
- Keep detailed diagnostics private or behind an authenticated operations endpoint.
- Reconcile the release report after the endpoint is changed and add a regression test that asserts no tenant counts, runtime versions, environment labels or memory details are returned publicly.

### 5. Environment validation — reconcile schema and runtime behavior

Evidence:
- `src/env.ts` validates `DATABASE_URL`, JWT secrets and other server variables; `REDIS_URL` defaults to localhost.
- `src/lib/redis.ts` treats a missing or placeholder `REDIS_URL` as Redis disabled and returns null.
- `.env.example` includes multiple Supabase URL/key variants and service configuration; it does not list every variable used in the source tree.

Recommendation:
- Build a canonical Vercel environment-variable inventory for Development, Preview and Production.
- Make Redis optional in validation only if the application is intentionally allowed to run without Redis; otherwise fail deployment validation clearly.
- Verify production-only secrets are configured in Vercel, never committed to Git.
- Keep Preview connected only to isolated staging resources, not production database/payment/email credentials.

### 6. File uploads and object storage — no Cloudflare R2 integration found

Evidence:
- No Cloudflare, Wrangler, R2 or Vercel deployment config files were found in the repository tree.
- `src/components/ui/FileUpload.tsx` is a browser-side file picker/validator; it does not itself provide durable object storage.
- The inspected bulk-upload routes process structured student/staff records and do not establish a general-purpose object-storage layer.
- No R2 SDK or explicit Supabase Storage upload implementation was found in the inspected paths.

Recommendation:
- Do not introduce R2 until the actual file use cases (student documents, profile images, school logos, exports, backups) and access-control requirements are inventoried.
- For the first implementation, prefer Supabase Storage if integrated access policies and simple application integration meet requirements.
- Consider R2 later for large public assets/downloads or egress-sensitive delivery, with private-object access, signed URLs, tenant scoping, lifecycle and backup rules designed first.

### 7. Admin system-health panel — reported metrics are not fully trustworthy

Evidence:
- `src/app/api/system-health/route.ts` is protected by `requireSuperAdmin`, but if the database query fails or returns no rows it returns hard-coded `DEFAULT_HEALTH` entries with healthy statuses, fixed latency and uptime percentages.
- `src/components/SystemHealthModal.tsx` also displays hard-coded SLA uptime and tenant-shard counts.

Risk:
- Operators can see a healthy/green dashboard while telemetry is unavailable or has not been measured. The hard-coded values must not be interpreted as real production uptime or capacity.

Recommendation:
- Replace fabricated defaults with explicit `unknown` / `unavailable` states.
- Source latency from actual measured probes and uptime from a real monitoring window; otherwise remove those metrics from the panel.
- Ensure a database query failure is rendered as degraded/unavailable, not healthy.

### 8. CI and build readiness

Evidence:
- `.github/workflows/ci.yml` runs Node 22, npm ci, npm audit, Prisma generation, operational SQL migrations on an isolated PostgreSQL service, TypeScript, ESLint, tests, production Next.js build and Playwright.
- The latest workflow run on `main` for the audited commit completed successfully (run 49038260150).
- CI currently provisions Postgres and Redis services and uses isolated dummy environment variables.

Recommendation:
- Preserve CI as a release gate.
- Add Vercel Preview deployment checks after the Vercel project is connected.
- Add a separate worker smoke test that verifies Redis connection and clean shutdown without dispatching real customer messages.
- Ensure Preview builds never run production migrations or use production secrets.

## Recommended target layout

- **Vercel:** Next.js web application, API routes and server actions.
- **Supabase:** PostgreSQL, current Supabase Auth/OAuth integrations, and optionally Supabase Storage.
- **Redis/Upstash:** BullMQ queues, distributed cache and any cross-instance session/rate-limit state that requires it.
- **Separate Node worker service:** `npm run worker`, with its own deployment, logs, health checks and graceful shutdown.
- **Cloudflare (incremental):** DNS only after domain/DNS review; Turnstile if bot protection is required; R2 only after storage requirements are defined. Avoid placing an orange-cloud proxy in front of Vercel until its caching, firewall and routing behavior has been intentionally tested.

## Implementation order

1. Connect Vercel to the repository and configure isolated Preview environment variables.
2. Fix the public health endpoint information exposure and align its tests/docs.
3. Set safe database pool sizing and confirm the exact Supabase pooled/direct URLs.
4. Deploy the BullMQ worker as a separate Node service and verify Redis-backed job processing.
5. Complete a storage inventory; choose Supabase Storage first unless a concrete R2 requirement emerges.
6. Add Cloudflare services one at a time, starting only after ownership and DNS records for the intended domain are confirmed.
7. Run Preview smoke tests, auth/RBAC tests, tenant-isolation tests, payment sandbox tests and staged load tests before Production cutover.

## Out of scope for this audit

- No production DNS or nameserver changes.
- No Vercel deployment or project/environment changes.
- No Supabase schema or data changes.
- No Cloudflare account, Worker, R2 bucket or Turnstile creation.
- No secrets copied into this report.
- No claim of measured production capacity; CI success is not a load test.
