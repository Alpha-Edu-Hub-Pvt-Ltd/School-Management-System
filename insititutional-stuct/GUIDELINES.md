# Alpha Edu Hub — Design, Data & Architecture Guidelines

> **Mandatory Standard**: This document establishes the non-negotiable architectural and design principles for the Alpha Edu Hub platform. All development, modifications, and future feature implementations must strictly adhere to these rules.

---

## 1. Codebase as Pure Structure — Zero Hardcoded Entity Names

The application source code (components, pages, layouts, hooks, API routes) must be **purely an abstract structural chassis**. The codebase must never embed or assume the identity of any school, individual, or administrative persona.

### Strict Decoupling Rules:
- **No Hardcoded Institution Names**: Never hardcode `"Green Valley School"` or any other institution name inside JSX, TSX, CSS, or fallback strings. The UI must dynamically resolve `institution?.name || 'Institutional Portal'` via `useInstitution()` or database context.
- **No Hardcoded Individual Names**: Never hardcode personal names (e.g. students, teachers, administrators, or parents) anywhere in components, forms, tables, mock arrays, or fallback strings. All identities must be queried dynamically from Supabase (`institutional_staff`, `institutional_students`, `users`).
- **Generic Placeholders Only**: Form input placeholders must use generic structural descriptors (e.g., `placeholder="e.g. Student Full Name"`, `placeholder="e.g. Guardian Full Name"`) instead of personal example names.
- **Dynamic Context Distribution**: All institutional submodules consume tenant context through `useInstitution()` from `@/context/InstitutionContext`, guaranteeing tenant data flows dynamically from the database to every view.

---

## 2. Supabase as the Single Source of Truth

The Supabase PostgreSQL database is the **exclusive, authoritative source of truth** for all platform data.

### Strict Data Integrity Rules:
- **Zero Hardcoded Metrics**: Never hardcode student counts, faculty figures, revenue amounts, attendance percentages, or dummy schedules inside components, views, or fallback conditions.
- **Zero Fake Fallback Numbers**: In API routes and UI states, never fallback to fabricated numbers (e.g., `'24'`, `'12480'`, `'854'`, `'96.4%'`, or fake trends like `'↑ +8.4%'`). If a query returns zero or null, the UI must accurately display `0` or a clean empty state.
- **Real-Time Aggregation**: All aggregate numbers (total students, active faculty, classes, collected fees, MRR) must be calculated dynamically via SQL queries (`COUNT(*)`, `SUM()`, `AVG()`) against database tables.
- **Zero Desynchronization**: The counters shown on the Super Admin dashboard must match the institutional dashboard, student directory, staff directory, and billing ledger with 100% mathematical consistency.

---

## 3. Anti-AI Slop Guidelines & UI Design Standards

To ensure a credible, enterprise-grade educational operating system, all consumer "AI slop" design patterns are strictly banned.

### A. Ban on Decorative Emojis
- **No Emojis Anywhere**: Never use emojis in greetings, headers, tables, badges, notices, or AI assistant replies (e.g., no emojis whatsoever).
- **Standardized Iconography**: Use clean, monochromatic SVG icons exclusively from `lucide-react` with uniform stroke widths (`w-3.5 h-3.5` to `w-5 h-5`).
- **Status Indicators**: Use standard colored dots (`w-1.5 h-1.5 rounded-full`) or semantic badges with Lucide icons (e.g. `CheckCircle2`, `Clock`, `AlertCircle`) instead of emoji glyphs.

### B. Standardized Typography & Hierarchy
- **Primary Font Stack**: Standardized Inter / system sans-serif font stack via `var(--font-inter), 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`.
- **Typographic Scale**:
  | Element | Tailwind Class | Usage |
  |---|---|---|
  | **Page Title** | `text-2xl font-bold tracking-tight text-slate-900` | Top-level view & module titles |
  | **Section Header** | `text-xl font-bold tracking-tight text-slate-900` | Major card groups & table titles |
  | **Card / Stat Header** | `text-base font-semibold text-slate-900` | Widget and sub-card titles |
  | **KPI Value** | `text-2xl font-bold text-slate-900` | Primary metric numbers |
  | **Body Text** | `text-xs font-normal text-slate-600` | Descriptions and prose |
  | **Table Headers** | `text-[10px] font-semibold uppercase tracking-wider text-slate-400` | Column definitions |
  | **Badges & Meta** | `text-[10px]` or `text-[11px] font-medium` | Tags, dates, and secondary labels |
- **No Cartoonish Oversized Fonts**: Avoid arbitrary huge font sizes (`text-5xl`, `text-6xl`, etc.) or inconsistent line-heights. Maintain restrained, executive hierarchy.

---

## 4. Single Test Institution Scope (Alpha Phase)

During the current structure and engine validation phase:
- The platform demonstrates **one particular test institution**: stored in the Supabase database under table `institutions`.
- **Canonical Test Dataset in Supabase**:
  - **1 Institutional Tenant**: Green Valley School (Ludhiana, Punjab • Active • Professional Plan • ₹14,999/mo).
  - **1 Enrolled Student**: Aarav Patel (`STU-2026-089` • Class 10 A • Fee Paid • 96.8% Attendance).
  - **1 Confirmed Faculty**: Riya Sharma (`STF-2026-014` • Mathematics Teacher & Class 10 A In-Charge • ₹45,000/mo).
  - **1 Active Class**: Grade 10 Section A (Room 204).
  - **6 Scheduled Slots**: Synchronized live in `institutional_schedules`.
  - **4 Active Notices**: Synchronized live in `institutional_notices`.
  - **Platform Metrics**: Reflects exactly 1 active institution, 1 student, and ₹14,999 MRR.
- **Removing Mock Duplicates**: Do not maintain parallel mock datasets in separate files or components. All additions, updates, or testing modifications must be executed against the Supabase PostgreSQL database directly.

---

## 5. Multi-Tenant Architecture & Database Principles

While currently demonstrating a single institution, the schema is strictly partitioned for multi-tenancy:
1. **Logical Tenant Isolation**: Every child record (`institutional_staff`, `institutional_students`, `institutional_schedules`, `institutional_notices`) must include `institution_id UUID REFERENCES institutions(id) ON DELETE CASCADE`.
2. **Database Connection Resiliency**:
   - Supabase project direct IPv6 address: `2406:da14:1772:ea00:18d3:54d6:ede:f87f`.
   - Node.js connection pooling in `src/lib/db.ts` uses bracketed IPv6 formatting to avoid environment IPv4 DNS resolution drops.
3. **No Unsanctioned Schema Mutations**: Any alterations to core tables must be codified in reproducible SQL migration scripts under `scripts/`.
