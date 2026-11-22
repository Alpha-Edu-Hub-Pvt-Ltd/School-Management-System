# Design & Data Standards — Alpha Edu Hub

This document defines the architectural, data governance, and UI design standards for Alpha Edu Hub. All developers and AI agents working on this codebase must adhere strictly to these principles.

---

## 1. Single Source of Truth (SSOT) — Supabase Database

1. **Zero Mock or Hardcoded Data**
   - No mock statistics, fake employee lists, or phantom numbers are permitted anywhere in components, routes, or skeletons.
   - All displayed metrics (Total Students, Total Faculty, Active Classes, Monthly Revenue, Attendance Rates, etc.) must be queried directly from the Supabase PostgreSQL database.
   - If a table has only 1 record, the application must display exactly 1 record, and all parent summary cards must calculate and display `1`.

2. **Single Test Institution Scope**
   - The platform is currently structured around **one active test institution**:
     - **Name:** Green Valley School
     - **Slug:** `green-valley`
     - **Domain:** `greenvalley.alphaeduhub.com`
     - **Location:** Ludhiana, Punjab
   - Database tables:
     - `institutions` (1 active tenant)
     - `institutional_staff` (1 faculty member: Riya Sharma, `STF-2026-014`)
     - `institutional_students` (1 student: Aarav Patel, `STU-2026-089`)
     - `institutional_schedules` (live period slots for Green Valley School)
     - `institutional_notices` (live notices for Green Valley School)

3. **Data Consistency Across Portals**
   - Any metric visible in the **Super Admin Portal** (`/`) must match the exact aggregated data of the **Institutional Portal** (`/institution`).
   - Example: If the database contains 1 student and 1 staff member, the Super Admin KPI cards must reflect:
     - Total Institutions: `1`
     - Total Students: `1`
     - Total Staff: `1`
   - Subtext capacities (e.g. "Quota: 80", "Capacity: 1,500") must reflect `max_staff_capacity` and `max_student_capacity` stored in the `institutions` database table.

---

## 2. UI & Design Standards — No "AI Slop"

1. **No Emojis Anywhere in the UI**
   - Do **NOT** use emojis (such as 👋, ✦, ★, 🏢, 👥, 🚀, 🎉, etc.) in greetings, button labels, card headers, empty states, or table cells.
   - Use clean, professional SVG icons from `lucide-react` (e.g. `User`, `Building2`, `Calendar`, `CheckCircle2`, `Layers`).

2. **Standardized Typography Scale**
   - Avoid oversized, cartoonish, or disproportionately huge font sizes (e.g., `text-4xl`, `text-3xl font-extrabold`, or huge decorative numbers in small cards).
   - Stick strictly to standard enterprise typography:
     - **Page Titles:** `text-2xl font-bold text-slate-900 tracking-tight`
     - **Section & Modal Headers:** `text-base font-bold text-slate-900` or `text-sm font-semibold`
     - **Card KPI Numbers:** `text-xl font-bold text-slate-900`
     - **Body Text:** `text-xs text-slate-600`
     - **Metadata & Subtext:** `text-[11px] text-slate-400`
     - **Badges & Labels:** `text-[10px] font-semibold tracking-wider`

3. **Clean Enterprise Dashboard Aesthetics**
   - Follow clean, restrained styling aligned with modern SaaS products (e.g., Linear, Stripe, Vercel).
   - Neutral backgrounds (`bg-[#F8FAFD]`), subtle slate borders (`border-slate-100` / `border-slate-200/90`), and gentle shadows (`shadow-[0_1px_3px_rgba(0,0,0,0.03)]` or `shadow-xs`).
   - Restrained accent colors: Indigo (`#4F46E5` / `indigo-600`) for primary actions, Emerald (`emerald-600`) for verified/active states, Slate for neutral chrome.

---

## 3. Structural Integrity & Navigation Rules

1. **Persistent Shell Architecture**
   - The sidebar and top navigation header must remain fixed and persistent across route changes.
   - Only the inner main body space swaps content when the user navigates between routes or modules.
   - Sidebar clicks must never trigger modal popups; they must render the corresponding module view directly inside the page canvas.

2. **Real-time Synchronization**
   - When database modifications occur (e.g., through the AI assistant or admin operations), dispatch the custom `platform-data-changed` event to re-fetch the single source of truth across all listening components without page reloads.

3. **Graceful Empty States**
   - When a table or list has no records in the database, render a clean, standard empty state with a Lucide icon, standard text, and a primary action button. Never inject phantom or fictional entries.
