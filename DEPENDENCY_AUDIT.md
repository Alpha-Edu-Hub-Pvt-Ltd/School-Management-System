# Dependency Audit

## Audit Execution & Remediation Status
- **Initial `npm audit --json`**: `36` vulnerabilities (`2` Critical: `next`, `cross-spawn`; `18` High; `16` Moderate).
- **Applied Non-Breaking Fix (`npm audit fix`)**: Patched **11 vulnerabilities** (`cross-spawn` Critical, `dompurify` High, `nodemailer` Moderate, `@t3-oss/env-core`, `follow-redirects`, `source-map-js`, `postcss-selector-parser`, `zip-stream`).
- **Remaining Advisories (`25` total: `1` Critical, `15` High, `9` Moderate)**:
  - `next@14.2.35` (**Critical** — fix requires major upgrade to `next@16.5.1`)
  - `@clerk/nextjs@5.7.6` (**High** — fix requires major upgrade to `7.12.4`)
  - `zod@3.23.8` / `@t3-oss/env-nextjs@0.10.1` (**High** — fix requires major upgrade to `zod@4.6.7` / `0.13.11`)
  - `exceljs@4.4.0` / `unzipper` (**High** — fix requires `exceljs@1.7.0` major change)
  - `xlsx@0.18.5` (**High** — `fix: false`, no npm patch available; recommend migrating export/import usage strictly to hardened `exceljs` or server-side CSV)
  - `eslint@8.57.0` / `eslint-config-next@14.2.35` / `glob` / `minimatch` (**High/Moderate dev-only** — fix requires `eslint-config-next@16.5.1` / `eslint@10.16.0`)
- **CI Gate**: `.github/workflows/ci.yml` includes `npm audit --audit-level=high`.
