# Pull Request Tracker — Alpha Edu Hub 15-Day ERP

Workflow update: Per explicit instruction, **no individual per-developer or per-day PRs** are raised after Day 1. All Days 1–15 execute sequentially on dedicated integration branch `feat/erp-15-day-consolidated` with separate commits per developer-day assignment, culminating in **ONE consolidated PR** targeting `main` after the Day 15 audit.

| PR / Ref | Scope | Branch | Commit | Status | Notes |
|---|---|---|---|---|---|
| PR #57 | Day 1 — Bilal (Module registry, teacher dashboard, login spoof fix, CSPRNG temp password) | `feat/bilal/day-01-security-module-registry` | `bd9f4fc` / merge `783efb6` | Merged to `main` | CI + Vercel green |
| PR #58 | Day 1 — Anupam (`institutions/[id]`, billing verify-payment, 5 fee Razorpay gates) | `fix/institutions-billing-razorpay-gates` | `4d107ed` / merge `c154237` | Merged to `main` | CI + Vercel green |
| Integrated | Day 1 — Sachin (camera policy, UI exports, `src/config/navigation.ts`) | `feat/sachin/day-01-shell-nav-spec` (`9e0ca41`) → `feat/erp-15-day-consolidated` | `451d23c` | Integrated locally | 98/98 offline tests passed |
| Pending Final PR | Days 1 (Sandeep) → 15 (All 4 devs) consolidated | `feat/erp-15-day-consolidated` → `main` | TBD (Day 15) | In progress | Single consolidated PR to be opened after Day 15 audit; do NOT merge/deploy without approval |
