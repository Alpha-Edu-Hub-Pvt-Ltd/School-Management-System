# Dependency Audit

## Audit Execution & Remediation Status — RESOLVED (`0` Vulnerabilities)
- **Initial `npm audit --json`**: `36` vulnerabilities (`2` Critical: `next`, `cross-spawn`; `18` High; `16` Moderate).
- **Step 1 — Non-Breaking Patch (`npm audit fix`)**: Patched **11 vulnerabilities** (`cross-spawn`, `dompurify`, `nodemailer`, etc.), leaving `25` major/unpatched advisories.
- **Step 2 — Clean Major Remediation & XLSX/ExcelJS Replacement (without `--force`)**:
  - Replaced unpatched `xlsx@0.18.5` (Prototype Pollution / ReDoS) and vulnerable `exceljs@4.4.0` (`unzipper` Zip Slip / `archiver` / `uuid` / `glob`) with zero-dependency **`fflate@0.8.4`** inside `src/lib/excel.ts` and `src/lib/spreadsheet-client.ts`, preserving `.xlsx` export, `.xlsx` template download, and `.xlsx`/`.csv` import with ZIP-bomb and prototype-pollution guards (`tests/unit/excel-ooxml.test.ts`).
  - Upgraded **`next`** `14.2.35 → 16.5.1`, **`react`** & **`react-dom`** `18.3.1 → 19.3.1` (+ `@types/react`, `@types/react-dom`).
  - Upgraded **`@clerk/nextjs`** `5.7.6 → 7.12.4` (updated `src/lib/clerk-auth.ts` for async `await auth()`).
  - Upgraded **`zod`** `3.23.8 → 4.6.7` & **`@t3-oss/env-nextjs`** `0.10.1 → 0.13.11` (migrated `.error.errors` → `.error.issues`, `z.record(z.string(), z.any())`, Zod v4 enum messages).
  - Upgraded **`eslint`** `8.57.0 → 10.16.0` & **`eslint-config-next`** `14.2.35 → 16.5.1` (`eslint.config.mjs`).
- **Final `npm audit --json`**: **`{"info":0,"low":0,"moderate":0,"high":0,"critical":0,"total":0}`** across `602` audited packages.
- **CI Gate**: `.github/workflows/ci.yml` enforces `npm audit --audit-level=high` (`exit 0`).
