# Alpha Edu Hub & Alphyn — Next-Phase Product & Architecture Roadmap

> **Purpose:** Living architectural blueprint and product specification capturing client feedback, honest engineering trade-offs (what is right, what is risky, and the recommended approach), database & security designs, and high-value monetizable features for both the Web Platform (`School-Management-System`) and Mobile App (`stu-Teach`).

---

## Executive Review of Client Feedback

| Feedback Item | What Is Right | What Is Wrong / Risky | Recommended Decision |
| :--- | :--- | :--- | :--- |
| **1. Tenant-Scoped Registration Numbers (`regNo@schoolnickname.in`)** | Students/staff across different schools MUST be able to share codes like `26101` or `FAC-2026-001` without colliding or failing auth. | **1)** Using `.in` domains you don't own (e.g. `@dps.in`) risks colliding with real external domains & confuses users into thinking it is a real inbox.<br>**2)** Using mutable "nicknames" breaks logins if renamed.<br>**3)** Currently `resolvePgAuthAccounts` loops over cross-tenant collisions when `tenantId` is omitted. | Drop global `UNIQUE (staff_code)`, replace with `UNIQUE (institution_id, staff_code)`. Standardize **Campus Login ID** as `<regNo>@<institution_slug>` (or `<regNo>@<slug>.alphaeduhub.in`), keep email strictly for real Gmail/OTP delivery, and **reject ambiguous bare-code logins (`409`)** when multiple schools match without a school selector. |
| **2. Department Role Isolation (Finance, Exam Controller, etc.)** | Finance clerks, Exam Controllers, and Transport managers must NOT see full Principal/Admin directories, and onboarding must assign their portal role. | Hiding sidebar links inside the existing Admin dashboard is **security theater (UI obfuscation)** and creates brittle code. Conversely, rewriting full CRUD pages from scratch for each role duplicates business logic and causes drift. | Build **Shared Domain Feature Modules + Dedicated Lean Role Portals (`/finance`, `/exam-controller`, `/transport`) + Server Capability RBAC (`requirePermission`)**. Replace hardcoded `'TEACHER'` in `mapStaffAuthRow` with real `portal_role` resolution. |
| **3. RFID / NFC Card Tap Attendance (Students & Teachers)** | Instant gate/class punch logging + parent arrival/departure push notifications is a huge operational win. | Locking schools into proprietary Windows-based hardware SDKs or expensive turnstiles stalls onboarding. Double taps without debounce corrupt IN/OUT logs. | Support **two zero-friction modes:** **(a)** *Phone-as-NFC-Kiosk* in `stu-Teach` / USB HID RFID readers (`card_uid`), and **(b)** Cloud webhook (`POST /api/attendance/rfid-punch`) for wall readers, with a 2-minute anti-passback debounce and instant parent push alerts. |
| **4. RMS (Grievance, Complaint & Request Portal)** | Schools need structured accountability rather than informal WhatsApp complaints. | Currently `institutional_students.grievances` is an unindexed `JSONB[]` blob edited only by Admin. No student submission flow, no department routing, no SLA. | Build normalized `institutional_tickets` + `institutional_ticket_messages` tables with auto-routing by category to Finance / Exam / Transport / Principal, two-way thread, R2 attachments, SLA tracking, and push updates. |
| **5. Bus Route Tracking + Conductor App + Transport Directory** | Parents & schools expect real-time school bus visibility and safety assurance. | Writing GPS pings every 2–5s into PostgreSQL saturates connection pools and costs money; putting full teacher/admin UI in front of conductors creates UX failure; `ACCESS_BACKGROUND_LOCATION` triggers Play Store rejections. | Store live GPS coordinates (`lat, lng, speed, stopIdx`) in **Upstash Redis** (10–15s interval, 10m TTL); persist only trip start/stop events & stop check-ins in PostgreSQL. Add a dedicated **3-button Conductor Mode** in `stu-Teach` using Foreground Service location. |
| **6. Academic Calendar Sync to Mobile Apps** | `institutional_calendar_events` already exists in Web Admin; syncing it eliminates manual notice reposts for holidays & PTMs. | `/api/student/*`, `/api/teacher/dashboard`, and `stu-Teach` do not currently read `institutional_calendar_events`, and the table currently has **0 PostgREST RLS policies**. | Add `target_audience` + `class_id` scoping to `institutional_calendar_events`, add RLS `SELECT` policies, expose via Student/Teacher bundles, and render a unified **Calendar + Exam + Holiday** timeline in `stu-Teach`. |

---

## Detailed Architecture & Implementation Blueprint

### Phase 1 — Multi-Tenant Login IDs & Staff Code Uniqueness

#### Current Codebase Diagnosis (Verified)
- `institutional_students` **already** uses composite unique `(institution_id, student_code)` (`institutional_students_inst_code_key`).
- `institutional_staff` **still** has a **global** unique constraint `institutional_staff_staff_code_key` (`UNIQUE (staff_code)`), forcing `getNextGlobalStaffSequence()` in `src/lib/staffCodes.ts` to auto-increment across every school on the platform.
- In `src/services/auth.service.ts` (`resolvePgAuthAccounts`), entering a bare registration code (e.g., `26101`) without `tenantId` queries across all institutions and iterates `for (const candidate of candidates)` trying the password against each — creating cross-school ambiguity if two schools assign the same code + temporary password.

#### Target Design
1. **Database Migration (`014_tenant_scoped_staff_code.sql`):**
   - Drop `institutional_staff_staff_code_key` and create `UNIQUE (institution_id, staff_code)`.
   - Add an immutable `institutions.short_code` (or reuse `institutions.slug`, which already has `institutions_slug_key`, keeping it lowercase `[a-z0-9-]{2,20}`).
2. **Campus Login ID Format (`@<slug>` or `@<slug>.campus` — NEVER fake `.in` domains):**
   - Standardize login identifier generation:
     - **Option A (Cleanest & Recommended):** `<regNo>@<institution_slug>` (e.g., `26101@alpha`, `FAC-2026-001@greenvalley`). Visually familiar (`@`), never collides with real `.in` external DNS domains owned by third parties, and clearly reads as a **Campus Login ID** rather than a Gmail inbox.
     - **Option B (If `@...in` is insisted on for UI familiarity):** `<regNo>@<slug>.alphaeduhub.in` (under our controlled domain `*.alphaeduhub.in`, never arbitrary `<nickname>.in`).
   - **Real Email Remains Separate:** Always store real `student_email` / `parent_email` / staff `email` for OTP, onboarding welcome emails, and password reset.
3. **Disambiguate Login (`src/services/auth.service.ts` + Login UI):**
   - Allow users to sign in using:
     1. Real verified Email (`anupam@gmail.com`)
     2. Qualified Campus Login ID (`26101@alpha` or `FAC-2026-001@alpha`)
     3. Bare Registration Number (`26101`) **ONLY** when `tenantId` is selected in the Login School Picker / White-Label app build, OR when exactly 1 active account across the entire platform matches that bare code. If `> 1` distinct institutions match a bare code, immediately return **`409 AMBIGUOUS_CAMPUS_ID`** prompting the user to select their school or append `@<school-slug>` rather than looping passwords across tenants.

---

### Phase 2 — Departmental Role Isolation & Modular Portals

#### Architectural Verdict: Neither "1 Bloated Admin UI" nor "Copy-Pasted Silos"
- **Why hiding tabs inside `/institution` fails:**
  - Any shared shell (`InstitutionContext`, `/api/institution/data`) still loads school-wide counts, notices, and directory endpoints unless every route is rewritten.
  - A single misconfigured link or React state leak exposes confidential HR salaries, grievances, or admin settings to junior staff.
  - Different departments have fundamentally different daily workflows (an Accountant processes collections & defaulters all day; an Exam Controller builds date-sheets, seating plans, and moderates marks).
- **Recommended Hybrid ("Modular Feature Engines + Role-Dedicated Workspaces + Capability RBAC"):**

| Staff Role Enum (`portal_role`) | Default Web Home Route | Mobile App Access (`stu-Teach`) | Core Capabilities Allowed | Explicitly Blocked From |
| :--- | :--- | :--- | :--- | :--- |
| **`ADMIN`** (Principal / Owner) | `/institution` | Optional / Preview | Full school management, staff role provisioning, archive/restore | Root Super Admin billing/backups |
| **`TEACHER`** (Faculty) | `/teacher` | Teacher Tabs + Homeroom | Own classes, attendance, homework, marks entry, materials, own leave/payslips | School-wide fee collection, payroll disbursement, other teachers' HR |
| **`FINANCE`** (`ACCOUNTANT`) | `/finance` | Finance Quick Desk (Optional) | Fee structures, counter receipts, defaulter radar, Razorpay reconciliation, payroll run, fee tickets | Exam mark editing, student promotion, academic timetable, deleting students |
| **`EXAM_CONTROLLER`** | `/exam-controller` | Exam Duty & Scanning (Optional) | Exam schedules, rooms/seating, invigilation duties, marks verification, moderation, publish results, hall tickets & report cards | Fee ledgers, bank/Razorpay secrets, payroll salaries, deleting staff |
| **`TRANSPORT_MANAGER`** | `/transport` | Transport Manager + Live Monitor | Buses, routes, stops, driver/conductor assignment, trip history, transport tickets, live GPS map | Academic marks, fees/payroll, HR salaries |
| **`CONDUCTOR`** (Bus Attendant) | *(Mobile Only)* | Lightweight 3-Button Trip UI | Start/End trip, stream GPS during active trip, check-in stops, scan student bus boarding NFC/list, trigger SOS | Everything else (students' grades, fees, home addresses beyond assigned stop) |

#### Implementation Steps
1. **Schema & Auth (`institutional_staff`):**
   - Add `portal_role VARCHAR(32) NOT NULL DEFAULT 'TEACHER'` + `permissions JSONB DEFAULT '[]'::jsonb` on `institutional_staff` (keeping `designation` as free-text job title like *"Senior Accounts Officer"*).
   - Update `mapStaffAuthRow` and `resolvePgAuthAccountById` in `src/services/auth.service.ts` to map `s.portal_role` (`TEACHER`, `ACCOUNTANT`/`FINANCE`, `EXAM_CONTROLLER`, `TRANSPORT_MANAGER`, `CONDUCTOR`) into the JWT `role` claim instead of hardcoding `'TEACHER'`.
   - Update `requireSuperAdminOrInstitutionAdmin` / create **`requirePermission(request, permission)`** in `src/lib/auth/guards.ts` so every API endpoint validates fine-grained permissions rather than ad-hoc flags.
2. **Route & UI Refactoring:**
   - Extract reusable workspace panels (`src/components/modules/fees/*`, `src/components/modules/exams/*`, `src/components/modules/payroll/*`) so Admin (`/institution/fees`), Finance (`/finance`), and Exam Controller (`/exam-controller`) share the exact same tested components inside separate, lightweight layouts and sidebars.
   - Lock `src/middleware.ts` so `/institution/*` allows **only** `ADMIN` & `SUPER_ADMIN` (never `FINANCE` or `EXAM_CONTROLLER` peeking into `/institution`), automatically redirecting each staff role to its own portal home.

---

### Phase 3 — RFID / NFC Smart Card Attendance (Students & Teachers)

#### Design Principles
- Support **universal UID-based NFC/RFID cards** (13.56 MHz Mifare/NTAG stickers inside standard PVC student/staff ID cards) — zero vendor lock-in.
- **Zero-Cost Gate Scanner Mode:** Build an **"NFC Gate Kiosk"** mode inside `stu-Teach` (using `react-native-nfc-manager` on Android phones) AND an **Admin/Kiosk Web Scanner Input** (works instantly with ₹1,200 USB RFID/Barcode readers that act like keyboard input + Enter).
- **Hardware Webhook Support:** Provide `POST /api/attendance/rfid-punch` authenticated by a per-campus hashed device key (`x-device-key` stored in `institutional_attendance_devices`) so dedicated ESP32/ZKTeco/turnstile wall readers can also post punches directly.

#### Schema (`015_rfid_attendance.sql`)
- `institutional_rfid_cards`: `id`, `institution_id`, `card_uid` (`UNIQUE (institution_id, card_uid)`), `holder_type ('STUDENT'|'STAFF')`, `holder_id UUID`, `status ('ACTIVE'|'LOST'|'REVOKED')`, `issued_at`.
- `institutional_attendance_devices`: `id`, `institution_id`, `device_name`, `location` (e.g. `"Main Gate"`, `"Bus #04"`), `api_key_hash`, `last_seen_at`, `is_active`.
- `institutional_punch_logs`: `id`, `institution_id`, `card_id`, `holder_type`, `holder_id`, `device_id`, `direction ('IN'|'OUT'|'BUS_BOARD'|'BUS_ALIGHT')`, `punched_at TIMESTAMPTZ`, `meta JSONB`.

#### Anti-Abuse & Operational Logic
- **Debounce Window (2 minutes):** Ignore duplicate card taps within 120s on the same device so accidental double-taps don't flip `IN → OUT`.
- **Automatic Daily Rollup:** First `IN` tap of the day upserts `PRESENT` (or `LATE` if after school cut-off time) into `institutional_attendance_records` (for students) and `institutional_staff.attendance_stats` (for faculty).
- **Real-Time Parent Notification:** Dispatch `dispatchInstitutionalPush` + optional WhatsApp/SMS: *"[Student Name] checked in at Main Gate at 07:54 AM."*

---

### Phase 4 — Relationship & Grievance Management System (RMS)

#### Moving Beyond `institutional_students.grievances` JSONB
Create normalized relational ticketing across Student/Parent, Teacher, and Department staff:

- **Tables (`016_institutional_rms_tickets.sql`):**
  - `institutional_tickets`: `id`, `institution_id`, `ticket_number` (`TKT-2026-0041`), `reporter_type ('STUDENT'|'PARENT'|'TEACHER')`, `reporter_id`, `category ('FEES'|'EXAMS'|'TRANSPORT'|'ACADEMICS'|'FACILITY'|'SAFETY'|'OTHER')`, `priority ('LOW'|'NORMAL'|'HIGH'|'URGENT')`, `assigned_department_role`, `assigned_staff_id`, `is_anonymous BOOLEAN DEFAULT false`, `subject`, `description`, `attachment_key` (R2), `status ('OPEN'|'IN_REVIEW'|'AWAITING_USER'|'RESOLVED'|'CLOSED'|'REOPENED')`, `sla_due_at`, `resolved_at`, `rating INT`.
  - `institutional_ticket_messages`: `id`, `ticket_id`, `sender_role`, `sender_id`, `sender_name`, `body`, `attachment_key`, `is_internal_note BOOLEAN DEFAULT false`, `created_at`.
- **Smart Auto-Routing:**
  - `FEES` → `FINANCE` | `EXAMS` → `EXAM_CONTROLLER` | `TRANSPORT` → `TRANSPORT_MANAGER` | `SAFETY` (or `is_anonymous = true`) → `ADMIN` (Principal only, hidden from teachers).
- **Escalation & SLA:** Overdue unresolved tickets (`NOW() > sla_due_at`) trigger an Admin escalation alert; parents rate resolution 1–5 stars after closing.

---

### Phase 5 — Transportation Directory, Bus Tracking & Lightweight Conductor App

#### Schema (`017_transportation_and_bus_tracking.sql`)
- `institutional_buses`: `id`, `institution_id`, `bus_number` (`"Bus-04"`), `registration_plate`, `capacity`, `driver_name`, `driver_phone`, `conductor_staff_id`, `gps_device_mode ('CONDUCTOR_APP'|'HARDWARE_GPS')`, `is_active`.
- `institutional_bus_routes`: `id`, `institution_id`, `bus_id`, `route_name` (`"North City Loop"`), `stops JSONB` (`[{ order, name, lat, lng, morning_eta, afternoon_eta }]`), `monthly_transport_fee`.
- `institutional_student_transport`: `id`, `institution_id`, `student_id`, `route_id`, `pickup_stop_order`, `drop_stop_order`, `status`.
- `institutional_bus_trips`: `id`, `institution_id`, `bus_id`, `route_id`, `conductor_id`, `trip_type ('MORNING_PICKUP'|'AFTERNOON_DROP')`, `status ('IN_PROGRESS'|'COMPLETED'|'EMERGENCY')`, `started_at`, `ended_at`, `stops_completed JSONB`.

#### Why Upstash Redis Must Handle Live Coordinates (Architecture Rule)
- **Live telemetry NEVER hammers PostgreSQL:**
  - While `trip.status === 'IN_PROGRESS'`, the Conductor app posts `POST /api/transport/location` every **10–15 seconds** (via `expo-location` Foreground Service notification — compliant with Google Play policy, no intrusive `ACCESS_BACKGROUND_LOCATION` needed unless screen-off).
  - Server stores latest snapshot in Redis: `bus:live:${institutionId}:${routeId}` with `EX 600` (contains `{ lat, lng, speedKmh, heading, currentStopOrder, updatedAt }`).
  - Parents & Admin poll `GET /api/transport/live?routeId=...` directly from Redis (zero Postgres queries, handles 5,000+ concurrent parents effortlessly).
  - **Proximity & Boarding Push Alerts:** When conductor taps *"Reached Stop #3"* (or GPS enters 500m radius of Stop #3), send Expo Push to students assigned to Stop #4 (*"Bus-04 is approaching Stop #4 (5 mins away)"*).

#### Lightweight Conductor Interface (`stu-Teach` — `CONDUCTOR` Role)
- Minimalist, high-contrast 3-action screen designed for zero friction:
  1. **Select Route & Tap `Start Morning / Afternoon Trip`** (huge green button).
  2. **Stop Checklist + NFC/Tap Student Boarding Toggle** (shows students expected at each stop + optional parent phone call button).
  3. **`Stop & Complete Trip`** + prominent red **`SOS / Breakdown Alert`** (notifies Admin & all parents on that route immediately).

---

### Phase 6 — Academic Calendar Synchronization (Admin → Student & Teacher Apps)

#### What Exists & What Is Missing
- **Exists:** `public.institutional_calendar_events` + `GET/POST/DELETE /api/institution/calendar` + Admin `AcademicCalendarCard.tsx`.
- **Missing:**
  1. Add columns `target_audience VARCHAR(32) DEFAULT 'all'` (`'all'|'students'|'teachers'`) and `class_id UUID NULL` to `institutional_calendar_events` + add `SELECT` RLS policy matching tenant claims.
  2. Return upcoming calendar events in `GET /api/teacher/dashboard` and `GET /api/student/dashboard` (plus dedicated `GET /api/student/calendar` & `GET /api/teacher/calendar` with `withCachedQuery` + invalidation when Admin adds/edits/deletes events).
  3. Render unified **School Calendar Tab/Card** in `stu-Teach` combining Holidays, School Events, Exam Schedules, and PTM dates — plus an optional **"Add to Device Calendar"** (`expo-calendar`) button.

---

## High-Value Differentiating Features (Revenue & Client Conversion Boosters)

To win enterprise K-12 contracts against legacy Indian ERPs (Entab, Fedena, MyClassboard, Teachmint) and justify higher per-student pricing + white-label setup fees, build these high-ROI differentiators:

### Tier 1 — Immediate "Closer" Features (High Willingness to Pay)
1. **Phone-as-NFC Gate & Bus Scanner ("Zero-Hardware Smart Campus")**
   - Schools avoid spending ₹50,000–₹2,00,000 on biometric/RFID hardware. Printing ₹20 NTAG215 NFC stickers inside student ID cards and using any ₹8,000 Android phone running `stu-Teach` in Kiosk Mode gives them live gate IN/OUT + bus boarding alerts on Day 1.
2. **Automated Fee Recovery Radar & One-Tap Payment Links (WhatsApp + Push)**
   - Schools recover lost revenue within 30 days of adopting the software: automatic 3-day pre-due reminders, 7-day overdue escalations, and deep-linked Razorpay UPI checkout right inside parent notifications.
3. **Admissions CRM & Public Lead Pipeline (`/apply/[schoolSlug]`)**
   - Embeddable white-label school inquiry form → campus visit scheduler → entrance assessment status → fee offer → **1-click "Convert to Enrolled Student"**. Directly helps school owners **grow admissions & revenue**, turning the ERP from an expense into a profit center.
4. **Tamper-Proof Digital Certificates with Public QR Verification (`/verify/[certHash]`)**
   - 1-click PDF generation for **Transfer Certificates (TC)**, **Bonafide Certificates**, **Character Certificates**, **Fee Receipts**, and **NEP 2020 Holistic Report Cards**, each stamped with an HMAC-signed QR code anyone (next school / university / employer) can scan to verify authenticity.

### Tier 2 — Academic & Operational "Sticky" Features (Retention Moats)
5. **AI Board-Pattern Question Paper & Lesson Plan Studio (Building on Existing Groq Integration)**
   - Teachers select Chapter + Board (CBSE/ICSE/State) + Difficulty Mix → generates formatted Section A/B/C/D printable exam paper PDF + Separate Marking Scheme / Answer Key + Bloom's taxonomy coverage in 15 seconds.
6. **1-Click Morning Substitute Arrangement Radar**
   - When a teacher applies for emergency leave at 7:00 AM, the Academic Coordinator gets an instant push notification listing the affected periods and the **currently free teachers** available to cover each period with 1 click (updating timetable master & notifying both teacher and students automatically).
7. **Parent-Teacher Meeting (PTM) Slot Booker & Virtual Queue**
   - Admins open PTM windows (e.g., Saturday 9 AM–1 PM, 10-min slots per homeroom teacher); parents book exact slots in `stu-Teach`, ending chaotic campus queues.
8. **Library & Asset Quick-Scan Inventory (Bonus Reuse of NFC/QR Scanner)**
   - Reuse the exact same mobile NFC/QR scanner to issue/return library books and track school lab equipment/tablets.

---

## Recommended Execution Sequence (Phased Sprints)

1. **Sprint 1 — Identity & Role Foundation (Weeks 1–2):**
   - Composite `UNIQUE (institution_id, staff_code)` + `<regNo>@<slug>` Campus Login ID + disambiguation check in `auth.service.ts`.
   - Calendar Sync to Student & Teacher mobile apps + RLS policy on `institutional_calendar_events`.
   - Complete Teacher Dashboard modernization (Issues `#47`, `#48`, `#49`).
2. **Sprint 2 — Departmental Workspaces & Capability RBAC (Weeks 3–4):**
   - Add `portal_role` + `permissions` on `institutional_staff` + `requirePermission()` guards.
   - Launch dedicated `/finance` (`FINANCE`/`ACCOUNTANT`) and `/exam-controller` (`EXAM_CONTROLLER`) web workspaces using shared UI modules; lock down `/institution/*` strictly to `ADMIN`.
3. **Sprint 3 — RMS Ticketing & QR-Verified Certificates (Weeks 5–6):**
   - Normalized `institutional_tickets` + Department routing + Student/Parent/Teacher ticket screens in `stu-Teach`.
   - Public `/verify/[certHash]` QR certificate verification + Bonafide/TC generator.
4. **Sprint 4 — Transport + NFC Smart Attendance Add-On Pack (Weeks 7–9):**
   - `Transportation` admin directory + Redis live GPS API + Lightweight Conductor mode in `stu-Teach`.
   - `institutional_rfid_cards` + `institutional_punch_logs` + Android NFC Kiosk & USB reader scanner + parent gate/bus push alerts.
