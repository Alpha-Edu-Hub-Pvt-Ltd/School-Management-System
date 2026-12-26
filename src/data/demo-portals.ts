import type { PortalKey } from '@/lib/auth/portals';

export interface DemoMetric {
  label: string;
  value: string;
  change: string;
  tone: 'blue' | 'emerald' | 'amber' | 'rose' | 'indigo';
}

export interface DemoBarPoint {
  label: string;
  value: number;
  hint: string;
}

export interface DemoActionRow {
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  status: 'Active' | 'Pending' | 'Approved' | 'Overdue' | 'Paid' | 'Published' | 'Flagged';
  canDecide?: boolean;
}

export interface DemoPortalData {
  key: PortalKey;
  workspaceTitle: string;
  campusLabel: string;
  personaName: string;
  personaRole: string;
  bannerSummary: string;
  metrics: DemoMetric[];
  barsTitle: string;
  bars: DemoBarPoint[];
  tableTitle: string;
  tableSubtitle: string;
  rows: DemoActionRow[];
  highlightsTitle: string;
  highlights: { label: string; detail: string; tag: string }[];
  quickActions: string[];
  showModuleToggles?: boolean;
  showSmartIdCard?: boolean;
  showQrScannerSim?: boolean;
}

export const DEMO_SCHOOL_MODULES: Array<{
  key: string;
  label: string;
  category: string;
  schoolA: boolean;
  schoolB: boolean;
}> = [
  { key: 'core_academics', label: 'Core Academics', category: 'Core', schoolA: true, schoolB: true },
  { key: 'admissions', label: 'Admissions', category: 'Department', schoolA: true, schoolB: true },
  { key: 'finance', label: 'Finance & Accounts', category: 'Department', schoolA: true, schoolB: true },
  { key: 'attendance', label: 'Attendance', category: 'Department', schoolA: true, schoolB: true },
  { key: 'examinations', label: 'Examinations & Results', category: 'Department', schoolA: true, schoolB: false },
  { key: 'hr', label: 'HR Management', category: 'Department', schoolA: true, schoolB: true },
  { key: 'payroll', label: 'Payroll (Separated)', category: 'Department', schoolA: true, schoolB: false },
  { key: 'library', label: 'Library', category: 'Department', schoolA: true, schoolB: false },
  { key: 'smart_id', label: 'Smart ID (Zero-PII QR)', category: 'Platform', schoolA: true, schoolB: true },
  { key: 'principal_dashboard', label: 'Principal Dashboard', category: 'Executive', schoolA: true, schoolB: true },
  { key: 'student_web_portal', label: 'Student Web Portal', category: 'Portal', schoolA: true, schoolB: false },
  { key: 'transport', label: 'Transport (P2 Planned)', category: 'Planned', schoolA: false, schoolB: true },
  { key: 'hostel', label: 'Hostel (P2 Planned)', category: 'Planned', schoolA: false, schoolB: true },
];

export const DEMO_SMART_ID_SCOPES: Record<
  string,
  { role: string; allowedFields: string[]; actionLabel: string; blockedNote: string }
> = {
  teacher: {
    role: 'Teacher Scan',
    allowedFields: ['Student: Aarav Sharma (Demo)', 'Class: Grade 8 · Section A', 'Attendance: 94.2%', 'Roll No: 08A-14'],
    actionLabel: 'Mark Present / Academic Note',
    blockedNote: 'Fee balances and home address are hidden for Teacher role.',
  },
  accountant: {
    role: 'Finance / Accountant Scan',
    allowedFields: ['Student: Aarav Sharma (Demo)', 'Class: Grade 8 · Section A', 'Fee Balance: ₹6,500 due (Q3)', 'Last Receipt: RCP-2026-4410'],
    actionLabel: 'Collect Fee / Print Receipt',
    blockedNote: 'Exam marks and discipline logs are hidden for Accountant role.',
  },
  librarian: {
    role: 'Librarian Scan',
    allowedFields: ['Student: Aarav Sharma (Demo)', 'Active Loans: 2 / 4 Books', 'Next Due: 02 Jan 2027', 'Pending Fines: ₹0'],
    actionLabel: 'Issue or Return Book',
    blockedNote: 'Payroll, marks, and personal contact data are hidden for Librarian role.',
  },
  examination: {
    role: 'Exam Controller Scan',
    allowedFields: ['Student: Aarav Sharma (Demo)', 'Hall Ticket: HT-2026-0814', 'Room: Block B · Hall 204', 'Seat: Row 3 · Seat 12'],
    actionLabel: 'Verify Exam Entry',
    blockedNote: 'Fee ledgers and parent contact data are hidden for Exam role.',
  },
};

export const DEMO_PORTAL_DATA: Record<PortalKey, DemoPortalData> = {
  'super-admin': {
    key: 'super-admin',
    workspaceTitle: 'Super Admin Control Plane',
    campusLabel: 'Alpha Edu Hub · Multi-Tenant SaaS (Demo)',
    personaName: 'Platform Owner (Demo)',
    personaRole: 'SUPER_ADMIN · Root Controls',
    bannerSummary: 'Toggle per-institution ERP modules live below (client-side preview only). Real root controls require authorized Google SSO.',
    metrics: [
      { label: 'Active Institutions', value: '48', change: '+6 this month', tone: 'blue' },
      { label: 'Total Students', value: '62,480', change: '+4.8% MoM', tone: 'emerald' },
      { label: 'MRR (₹20 / Student)', value: '₹12.49 L', change: '98.4% collected', tone: 'indigo' },
      { label: 'Suspended / Alerts', value: '2', change: 'Review queue', tone: 'amber' },
    ],
    barsTitle: 'Module Adoption Across Active Schools (%)',
    bars: [
      { label: 'Academics', value: 100, hint: '48 / 48' },
      { label: 'Attendance', value: 94, hint: '45 / 48' },
      { label: 'Finance', value: 88, hint: '42 / 48' },
      { label: 'Admissions', value: 79, hint: '38 / 48' },
      { label: 'Library', value: 52, hint: '25 / 48' },
      { label: 'Student Web', value: 40, hint: '19 / 48' },
    ],
    tableTitle: 'Tenant Institutions & Subscription Status',
    tableSubtitle: 'Independent per-school module flags preserve historical records when disabled.',
    rows: [
      { id: 'SCH-01', title: 'Alpha Public School (School A)', subtitle: '1,420 students · 94 staff · Plan: ERP Full', meta: '11 modules ON', status: 'Active' },
      { id: 'SCH-02', title: 'Crescent Valley Academy (School B)', subtitle: '980 students · 62 staff · Plan: Core + Transport', meta: '8 modules ON', status: 'Active' },
      { id: 'SCH-03', title: 'Sunrise International', subtitle: '610 students · Pending renewal invoice', meta: 'Grace window', status: 'Pending', canDecide: true },
      { id: 'SCH-04', title: 'Horizon Convent School', subtitle: '340 students · Overdue 21 days', meta: 'Auto-suspend flagged', status: 'Flagged', canDecide: true },
    ],
    highlightsTitle: 'Recent Root Audit Events',
    highlights: [
      { label: 'Module Updated', detail: 'Enabled student_web_portal for School A (JSONB merge)', tag: 'AUDIT' },
      { label: 'Token Revocation', detail: 'Invalidated outdated sessions after role change on SCH-02', tag: 'SECURITY' },
      { label: 'Capacity Check', detail: 'School A reached 1,420 / 1,500 licensed student seats', tag: 'QUOTA' },
    ],
    quickActions: ['Toggle School Modules', 'View Usage Analytics', 'Inspect Audit Log', 'Manage Plan Limits'],
    showModuleToggles: true,
  },
  'institution-admin': {
    key: 'institution-admin',
    workspaceTitle: 'Institution Admin Command Center',
    campusLabel: 'Alpha Public School · Demo Campus',
    personaName: 'Priya Nair (Demo)',
    personaRole: 'INSTITUTION_ADMIN',
    bannerSummary: 'Monitor enabled departments, assign multi-role staff permissions, and approve sensitive operations.',
    metrics: [
      { label: 'Enrolled Students', value: '1,420', change: '+38 new', tone: 'blue' },
      { label: 'Active Staff Accounts', value: '94', change: '14 multi-role', tone: 'emerald' },
      { label: 'Pending Approvals', value: '7', change: '3 refunds · 4 leaves', tone: 'amber' },
      { label: 'Enabled Modules', value: '11 / 13', change: 'Controlled by Super Admin', tone: 'indigo' },
    ],
    barsTitle: 'Department Operational Health (%)',
    bars: [
      { label: 'Admissions', value: 86, hint: '124 apps' },
      { label: 'Finance', value: 91, hint: '₹48.2L / ₹53L' },
      { label: 'Attendance', value: 95, hint: 'Today marked' },
      { label: 'Exams', value: 74, hint: 'Term 2 prep' },
      { label: 'Library', value: 82, hint: '342 loans' },
      { label: 'HR / Payroll', value: 89, hint: 'Dec cycle' },
    ],
    tableTitle: 'Approval Inbox & Staff Access Requests',
    tableSubtitle: 'Click Approve or Reject to test workflow state updates in Demo Mode.',
    rows: [
      { id: 'APR-401', title: 'Fee Refund Request · ₹4,500', subtitle: 'Submitted by Finance · Student: Grade 6B withdrawal', meta: '2h ago', status: 'Pending', canDecide: true },
      { id: 'APR-402', title: 'Assign Librarian + Teacher Role', subtitle: 'Staff: Meera Kulkarni · Dual workspace switch', meta: '5h ago', status: 'Pending', canDecide: true },
      { id: 'APR-403', title: 'Attendance Correction · Grade 9A', subtitle: 'Date: 22 Dec · 3 students marked absent in error', meta: 'Yesterday', status: 'Pending', canDecide: true },
      { id: 'APR-404', title: 'Exam Result Publish · Term 1', subtitle: 'Submitted by Examination Controller', meta: '2 days ago', status: 'Approved' },
    ],
    highlightsTitle: 'Role & Permission Guardrails',
    highlights: [
      { label: 'Module Lock', detail: 'Transport & Hostel remain locked (disabled by Super Admin)', tag: 'POLICY' },
      { label: 'Immediate Revoke', detail: 'perm_version bump clears cached permissions instantly', tag: 'RBAC' },
      { label: 'Audit Coverage', detail: 'All access, approval, and fee decisions are tenant-scoped', tag: 'LOG' },
    ],
    quickActions: ['Create Staff Account', 'Assign Custom Role', 'Review Approvals', 'Export Audit Report'],
  },
  principal: {
    key: 'principal',
    workspaceTitle: 'Principal Executive Dashboard',
    campusLabel: 'Alpha Public School · Demo Campus',
    personaName: 'Dr. Arvind Menon (Demo)',
    personaRole: 'PRINCIPAL · Read + Approvals',
    bannerSummary: 'Cross-department academic, attendance, admission, and financial snapshot with grounded insights.',
    metrics: [
      { label: 'School Attendance', value: '94.6%', change: '+1.2% vs Nov', tone: 'emerald' },
      { label: 'Avg Exam Score', value: '78.4%', change: 'Term 1 published', tone: 'blue' },
      { label: 'Fee Collection Rate', value: '90.9%', change: '₹48.2 L collected', tone: 'indigo' },
      { label: 'Admissions Filled', value: '88%', change: '132 / 150 seats', tone: 'amber' },
    ],
    barsTitle: 'Grade-Wise Term 1 Performance (%)',
    bars: [
      { label: 'Grade 6', value: 82, hint: 'Avg 82%' },
      { label: 'Grade 7', value: 79, hint: 'Avg 79%' },
      { label: 'Grade 8', value: 84, hint: 'Avg 84%' },
      { label: 'Grade 9', value: 73, hint: 'Avg 73%' },
      { label: 'Grade 10', value: 86, hint: 'Avg 86%' },
      { label: 'Grade 12', value: 80, hint: 'Avg 80%' },
    ],
    tableTitle: 'Executive Decisions Waiting on Principal',
    tableSubtitle: 'Approvals escalated from Academics, HR, Examinations, and Admissions.',
    rows: [
      { id: 'PRC-101', title: 'Approve Term 2 Final Exam Timetable', subtitle: 'Exam Controller · 14 subjects · 2 halls', meta: 'Due tomorrow', status: 'Pending', canDecide: true },
      { id: 'PRC-102', title: 'Merit Scholarship Batch (12 students)', subtitle: 'Finance · Total waiver: ₹1.18 L', meta: 'Due 29 Dec', status: 'Pending', canDecide: true },
      { id: 'PRC-103', title: 'Faculty Leave · 4 Days (Medical)', subtitle: 'HR Dept · Substitute assigned: R. Verma', meta: 'Today', status: 'Pending', canDecide: true },
      { id: 'PRC-104', title: 'Annual Day Academic Calendar Shift', subtitle: 'Academics Dept · Approved for 18 Jan', meta: 'Completed', status: 'Approved' },
    ],
    highlightsTitle: 'Grounded Campus Insights',
    highlights: [
      { label: 'Attendance Alert', detail: 'Grade 9B dipped to 86.1% this week — follow-up recommended', tag: 'INSIGHT' },
      { label: 'Fee Follow-Up', detail: '34 families have Q3 instalments pending over 15 days', tag: 'FINANCE' },
      { label: 'Strongest Subject', detail: 'Mathematics averaged 87.2% across Grades 8–10', tag: 'ACADEMIC' },
    ],
    quickActions: ['Review Approvals', 'Download Board Brief', 'Compare Grades', 'View Fee Summary'],
  },
  admissions: {
    key: 'admissions',
    workspaceTitle: 'Admissions & Enrollment Workspace',
    campusLabel: 'Alpha Public School · AY 2027–28',
    personaName: 'Sneha Rao (Demo)',
    personaRole: 'ADMISSION_OFFICER',
    bannerSummary: 'Manage enquiries, verify documents, allocate admission numbers atomically, and hand off enrolled students to Finance.',
    metrics: [
      { label: 'Total Enquiries', value: '312', change: '+24 this week', tone: 'blue' },
      { label: 'Pending Verification', value: '29', change: 'Docs uploaded', tone: 'amber' },
      { label: 'Approved & Enrolled', value: '132', change: '88% seat fill', tone: 'emerald' },
      { label: 'Finance Handoff Queue', value: '11', change: 'Fee invoices ready', tone: 'indigo' },
    ],
    barsTitle: 'Admissions Funnel Conversion (%)',
    bars: [
      { label: 'Enquiries', value: 100, hint: '312' },
      { label: 'Applications', value: 68, hint: '212' },
      { label: 'Verified', value: 51, hint: '159' },
      { label: 'Approved', value: 46, hint: '143' },
      { label: 'Enrolled', value: 42, hint: '132' },
    ],
    tableTitle: 'Active Applications & Finance Handoff',
    tableSubtitle: 'Search by student name or grade; approve to simulate atomic admission number + finance handoff.',
    rows: [
      { id: 'ADM-2701', title: 'Riya Deshmukh · Grade 1A', subtitle: 'Birth cert + Transfer cert verified · Fee: ₹42,000/yr', meta: 'Docs Ready', status: 'Pending', canDecide: true },
      { id: 'ADM-2702', title: 'Kabir Patel · Grade 6B', subtitle: 'Sibling discount eligible (10%) · Fee: ₹54,000/yr', meta: 'Verification', status: 'Pending', canDecide: true },
      { id: 'ADM-2703', title: 'Ananya Iyer · Grade 9A', subtitle: 'Admission No: APS-2027-0131 · Handed to Finance', meta: 'Handoff Done', status: 'Approved' },
      { id: 'ADM-2704', title: 'Vihaan Gupta · Grade 4C', subtitle: 'Awaiting previous school TC scan', meta: 'Follow-up', status: 'Flagged' },
    ],
    highlightsTitle: 'Workflow Safeguards',
    highlights: [
      { label: 'Atomic Seat Lock', detail: 'Row-level locking prevents overselling section capacity', tag: 'DB' },
      { label: 'Finance Handoff', detail: 'Enrolled record generates initial invoice using total_annual_fee', tag: 'SYNC' },
      { label: 'Zero PII QR', detail: 'Smart ID issued immediately with revocable token', tag: 'ID' },
    ],
    quickActions: ['New Enquiry', 'Verify Documents', 'Approve & Enroll', 'Open Finance Handoff'],
  },
  finance: {
    key: 'finance',
    workspaceTitle: 'Finance & Accounts Workspace',
    campusLabel: 'Alpha Public School · FY 2026–27',
    personaName: 'Rajesh Sharma (Demo)',
    personaRole: 'ACCOUNTANT · Finance Module',
    bannerSummary: 'Track fee collection, admission handoffs, scholarships, pending dues, refund approvals, and Razorpay reconciliation.',
    metrics: [
      { label: 'Collected (FY)', value: '₹48.2 L', change: '90.9% of target', tone: 'emerald' },
      { label: 'Pending Dues', value: '₹4.8 L', change: '34 families', tone: 'amber' },
      { label: 'Admission Handoffs', value: '11', change: '₹5.1 L invoices', tone: 'blue' },
      { label: 'Refunds Pending', value: '3', change: '₹13,500 total', tone: 'rose' },
    ],
    barsTitle: 'Monthly Fee Collection Trend (₹ Lakhs)',
    bars: [
      { label: 'Jul', value: 78, hint: '₹7.8L' },
      { label: 'Aug', value: 92, hint: '₹9.2L' },
      { label: 'Sep', value: 84, hint: '₹8.4L' },
      { label: 'Oct', value: 70, hint: '₹7.0L' },
      { label: 'Nov', value: 80, hint: '₹8.0L' },
      { label: 'Dec', value: 78, hint: '₹7.8L' },
    ],
    tableTitle: 'Fee Ledger, Discounts & Refund Approvals',
    tableSubtitle: 'Server-validated Razorpay signatures and immutable receipt logs protect every transaction.',
    rows: [
      { id: 'RCP-4412', title: 'Aarav Sharma · Grade 8A', subtitle: 'Instalment Q3 · Razorpay UPI · Receipt generated', meta: '₹13,500', status: 'Paid' },
      { id: 'HND-088', title: 'Ananya Iyer · Grade 9A (Admission Handoff)', subtitle: 'New enrollment invoice ready for activation', meta: '₹58,000', status: 'Pending', canDecide: true },
      { id: 'DSC-019', title: 'Sibling Scholarship · 10% Waiver', subtitle: 'Applied to Kabir Patel · Needs finance sign-off', meta: '-₹5,400', status: 'Pending', canDecide: true },
      { id: 'DUE-311', title: 'Rohan Joshi · Grade 10C', subtitle: 'Q2 + Q3 instalment overdue by 18 days', meta: '₹24,000', status: 'Overdue' },
    ],
    highlightsTitle: 'Reconciliation Status',
    highlights: [
      { label: 'Razorpay Sync', detail: '100% of webhook payments matched with zero duplicates', tag: 'OK' },
      { label: 'Fee Structure', detail: 'Mapped directly to total_annual_fee & instalment splits', tag: 'SCHEMA' },
      { label: 'Refund Guard', detail: 'Refunds above ₹2,000 require Institution Admin approval', tag: 'POLICY' },
    ],
    quickActions: ['Collect Fee', 'Process Handoff', 'Issue Receipt', 'Reconcile Gateway'],
  },
  academics: {
    key: 'academics',
    workspaceTitle: 'Academics & Timetable Workspace',
    campusLabel: 'Alpha Public School · AY 2026–27',
    personaName: 'Kavita Joshi (Demo)',
    personaRole: 'ACADEMIC_COORDINATOR',
    bannerSummary: 'Configure classes, sections, subjects, teacher allocations, academic calendar, and weekly timetables.',
    metrics: [
      { label: 'Classes & Sections', value: '36', change: 'Grades 1–12', tone: 'blue' },
      { label: 'Mapped Subjects', value: '18', change: '100% allocated', tone: 'emerald' },
      { label: 'Assigned Teachers', value: '64', change: '0 period clashes', tone: 'indigo' },
      { label: 'Syllabus Progress', value: '76%', change: 'On track Term 2', tone: 'amber' },
    ],
    barsTitle: 'Syllabus Completion by Stream (%)',
    bars: [
      { label: 'Maths', value: 82, hint: '82%' },
      { label: 'Science', value: 78, hint: '78%' },
      { label: 'English', value: 85, hint: '85%' },
      { label: 'Social', value: 71, hint: '71%' },
      { label: 'CS / AI', value: 88, hint: '88%' },
      { label: 'Languages', value: 74, hint: '74%' },
    ],
    tableTitle: 'Sections, Class Teachers & Timetable Status',
    tableSubtitle: 'Changes automatically sync to authorized Teacher and Student portals.',
    rows: [
      { id: 'CLS-08A', title: 'Grade 8 · Section A', subtitle: 'Class Teacher: Meera Kulkarni · 40 students', meta: '35 periods/wk', status: 'Published' },
      { id: 'CLS-09B', title: 'Grade 9 · Section B', subtitle: 'Class Teacher: R. Verma · 38 students', meta: 'Clash check OK', status: 'Published' },
      { id: 'CLS-10A', title: 'Grade 10 · Section A', subtitle: 'Mock Board Timetable Draft v2', meta: 'Needs review', status: 'Pending', canDecide: true },
      { id: 'CLS-12S', title: 'Grade 12 · Science', subtitle: 'Lab rotation updated for Physics & Chemistry', meta: 'Active', status: 'Active' },
    ],
    highlightsTitle: 'Academic Calendar Notes',
    highlights: [
      { label: 'Term 2 Exams', detail: 'Commence 15 Feb 2027 (hall tickets open 05 Feb)', tag: 'DATE' },
      { label: 'PTM Schedule', detail: 'Saturday 09 Jan 2027 · 09:00–13:00', tag: 'EVENT' },
      { label: 'Draft Protection', detail: 'Unpublished timetables remain hidden from Teacher/Student views', tag: 'RBAC' },
    ],
    quickActions: ['Manage Sections', 'Allocate Teachers', 'Edit Timetable', 'Update Syllabus'],
  },
  attendance: {
    key: 'attendance',
    workspaceTitle: 'Attendance Management Workspace',
    campusLabel: 'Alpha Public School · Daily Register',
    personaName: 'Suresh Nair (Demo)',
    personaRole: 'ATTENDANCE_CLERK',
    bannerSummary: 'Monitor daily and period-wise registers, late arrivals, correction requests, and absence notifications.',
    metrics: [
      { label: 'Present Today', value: '1,343', change: '94.6% campus', tone: 'emerald' },
      { label: 'Absent Today', value: '56', change: 'SMS alerts queued', tone: 'rose' },
      { label: 'Late Arrivals', value: '21', change: 'Gate log synced', tone: 'amber' },
      { label: 'Corrections Pending', value: '4', change: 'Needs review', tone: 'blue' },
    ],
    barsTitle: 'Weekly Attendance Percentage (%)',
    bars: [
      { label: 'Mon', value: 95, hint: '95.1%' },
      { label: 'Tue', value: 96, hint: '95.8%' },
      { label: 'Wed', value: 93, hint: '93.2%' },
      { label: 'Thu', value: 94, hint: '94.4%' },
      { label: 'Fri', value: 95, hint: '94.9%' },
      { label: 'Sat', value: 91, hint: '91.0%' },
    ],
    tableTitle: 'Attendance Correction & Leave Requests',
    tableSubtitle: 'Corrections require reason + audit trail before altering locked daily registers.',
    rows: [
      { id: 'ATT-901', title: 'Grade 8A · Period 2 Correction', subtitle: 'Student attended sports meet · Marked Absent by mistake', meta: '26 Dec', status: 'Pending', canDecide: true },
      { id: 'ATT-902', title: 'Grade 9B · Late-to-Present Adjustment', subtitle: 'Bus delay · 5 students arrived 08:25 AM', meta: '26 Dec', status: 'Pending', canDecide: true },
      { id: 'ATT-903', title: 'Grade 6C · Full Day Register', subtitle: 'Submitted by class teacher at 09:05 AM', meta: '39 / 40 present', status: 'Approved' },
      { id: 'ATT-904', title: 'Grade 10B · Register Pending', subtitle: 'Reminder dispatched to substitute teacher', meta: 'Due 10:00 AM', status: 'Flagged' },
    ],
    highlightsTitle: 'Notification & Register Health',
    highlights: [
      { label: 'Registers Locked', detail: '34 / 36 sections submitted before 09:30 AM', tag: 'LIVE' },
      { label: 'Absence Alerts', detail: 'Automated parent push alerts ready on mobile app', tag: 'MOBILE' },
      { label: 'Audit Trail', detail: 'Before/after attendance states preserved permanently', tag: 'LOG' },
    ],
    quickActions: ['Mark Register', 'Review Corrections', 'View Late Arrivals', 'Export Monthly Sheet'],
  },
  examination: {
    key: 'examination',
    workspaceTitle: 'Examination Controller Workspace',
    campusLabel: 'Alpha Public School · Term 1 / Term 2',
    personaName: 'Dr. Rekha Iyer (Demo)',
    personaRole: 'EXAM_CONTROLLER',
    bannerSummary: 'Schedule exams, generate seating & hall tickets, assign invigilation duties, enter marks, and publish results.',
    metrics: [
      { label: 'Upcoming Exams', value: '14', change: 'Starts 15 Feb', tone: 'indigo' },
      { label: 'Hall Tickets Ready', value: '1,420', change: '100% mapped', tone: 'emerald' },
      { label: 'Marks Verified', value: '92%', change: '8% pending review', tone: 'amber' },
      { label: 'Published Results', value: 'Term 1', change: 'Report cards live', tone: 'blue' },
    ],
    barsTitle: 'Subject-Wise Marks Moderation (%)',
    bars: [
      { label: 'Maths', value: 100, hint: '100%' },
      { label: 'Physics', value: 96, hint: '96%' },
      { label: 'Chem', value: 90, hint: '90%' },
      { label: 'English', value: 100, hint: '100%' },
      { label: 'Biology', value: 84, hint: '84%' },
      { label: 'CS', value: 100, hint: '100%' },
    ],
    tableTitle: 'Exam Schedules, Hall Tickets & Publishing',
    tableSubtitle: 'Accountant role is blocked from marks APIs; students see published results only.',
    rows: [
      { id: 'EXM-201', title: 'Term 2 Mathematics · Grade 10', subtitle: 'Block B · Halls 201–204 · 12 invigilators assigned', meta: '15 Feb 2027', status: 'Published' },
      { id: 'EXM-202', title: 'Grade 9 Science Practical Marks', subtitle: 'Awaiting final HOD moderation sign-off', meta: '118 entries', status: 'Pending', canDecide: true },
      { id: 'EXM-203', title: 'Term 1 Report Card Batch', subtitle: 'Released to Student Web Portal & Mobile App', meta: '1,420 cards', status: 'Published' },
      { id: 'EXM-204', title: 'Hall Ticket QR Verification Batch', subtitle: 'Zero-PII seat tokens linked to Smart ID', meta: 'Active', status: 'Active' },
    ],
    highlightsTitle: 'Smart ID Exam Verification',
    highlights: [
      { label: 'Seat Lookup', detail: 'Scanning a student QR displays hall, row, and seat only', tag: 'QR' },
      { label: 'Privacy Guard', detail: 'Student marks API enforces strict self-only ownership', tag: 'SEC' },
      { label: 'Fallback Safe', detail: 'Optional hall-ticket lookup errors propagate safely as 503', tag: 'OPS' },
    ],
    quickActions: ['Create Exam', 'Generate Hall Tickets', 'Assign Invigilators', 'Publish Results'],
    showQrScannerSim: true,
  },
  'hr-payroll': {
    key: 'hr-payroll',
    workspaceTitle: 'HR & Payroll Workspace',
    campusLabel: 'Alpha Public School · Staff Operations',
    personaName: 'Deepa Verma (Demo)',
    personaRole: 'HR_MANAGER · Payroll Separated',
    bannerSummary: 'HR records and leave management remain cleanly separated from Payroll salary processing permissions.',
    metrics: [
      { label: 'Total Employees', value: '94', change: '64 teaching · 30 staff', tone: 'blue' },
      { label: 'Staff Present', value: '91 / 94', change: '3 approved leaves', tone: 'emerald' },
      { label: 'Dec Payroll Pool', value: '₹42.6 L', change: 'Draft ready', tone: 'indigo' },
      { label: 'Leave Requests', value: '5', change: 'Pending approval', tone: 'amber' },
    ],
    barsTitle: 'Department Headcount Breakdown',
    bars: [
      { label: 'Teaching', value: 100, hint: '64 staff' },
      { label: 'Admin', value: 22, hint: '14 staff' },
      { label: 'Library', value: 8, hint: '4 staff' },
      { label: 'Finance', value: 10, hint: '5 staff' },
      { label: 'Support', value: 12, hint: '7 staff' },
    ],
    tableTitle: 'Leave Queue & Payroll Approvals',
    tableSubtitle: 'HR-only staff cannot edit salary runs; Payroll-only officers route directly to /institution/payroll.',
    rows: [
      { id: 'LVE-301', title: 'R. Verma · Casual Leave (2 days)', subtitle: 'Substitute assigned for Grade 9B Physics', meta: '29–30 Dec', status: 'Pending', canDecide: true },
      { id: 'LVE-302', title: 'Neha Singh · Medical Leave (3 days)', subtitle: 'Certificate attached · HR review', meta: '27–29 Dec', status: 'Pending', canDecide: true },
      { id: 'PAY-1201', title: 'December 2026 Payslip Run', subtitle: '94 employees · Net payout ₹42.6 L · Needs CFO/Admin lock', meta: 'Payroll Only', status: 'Pending', canDecide: true },
      { id: 'EMP-044', title: 'Meera Kulkarni · Staff Record Updated', subtitle: 'Dual role: Teacher + Librarian active', meta: 'Synced', status: 'Approved' },
    ],
    highlightsTitle: 'Permission Separation',
    highlights: [
      { label: 'HR ≠ Payroll', detail: 'Separate module flags & RBAC grants (hr:* vs payroll:*)', tag: 'RBAC' },
      { label: 'Self Payslips', detail: 'Teachers can download only their own verified payslips', tag: 'SELF' },
      { label: 'Legacy Migration', detail: 'migrate-legacy-leaves.sql preserves historical leave rows', tag: 'DB' },
    ],
    quickActions: ['Register Employee', 'Approve Leaves', 'Process Payroll', 'Generate Payslips'],
  },
  library: {
    key: 'library',
    workspaceTitle: 'Library Management Workspace',
    campusLabel: 'Alpha Public School · Central Library',
    personaName: 'Meera Kulkarni (Demo)',
    personaRole: 'LIBRARIAN · Smart ID Enabled',
    bannerSummary: 'Manage book catalogue, physical copies, issue/return loans, overdue fines, and zero-PII QR student identification.',
    metrics: [
      { label: 'Total Titles', value: '6,840', change: '11,220 physical copies', tone: 'blue' },
      { label: 'Active Loans', value: '342', change: '28 issued today', tone: 'emerald' },
      { label: 'Overdue Books', value: '19', change: 'Auto-reminders sent', tone: 'rose' },
      { label: 'Fines Collected', value: '₹4,250', change: 'This term', tone: 'amber' },
    ],
    barsTitle: 'Category Circulation (Loans / Month)',
    bars: [
      { label: 'Science', value: 88, hint: '96 loans' },
      { label: 'Fiction', value: 94, hint: '102 loans' },
      { label: 'Maths', value: 72, hint: '78 loans' },
      { label: 'History', value: 58, hint: '64 loans' },
      { label: 'Exam Prep', value: 84, hint: '92 loans' },
    ],
    tableTitle: 'Active Book Loans & Overdue Tracking',
    tableSubtitle: 'Scan any student Smart ID below to preview Librarian-scoped verification.',
    rows: [
      { id: 'LIB-501', title: 'Concepts of Physics · Copy #B-402', subtitle: 'Issued to: Aarav Sharma (8A) · Due: 02 Jan 2027', meta: 'Active', status: 'Active' },
      { id: 'LIB-502', title: 'NCERT Mathematics IX · Copy #M-118', subtitle: 'Issued to: Rohan Joshi (10C) · Overdue 6 days', meta: 'Fine ₹30', status: 'Overdue', canDecide: true },
      { id: 'LIB-503', title: 'Wings of Fire · Copy #F-089', subtitle: 'Returned in good condition · Re-shelved', meta: 'Returned', status: 'Approved' },
      { id: 'LIB-504', title: 'Organic Chemistry Ref · Copy #C-221', subtitle: 'Hold request · Grade 12 Science', meta: 'Queue #1', status: 'Pending', canDecide: true },
    ],
    highlightsTitle: 'Zero-PII QR Controls',
    highlights: [
      { label: 'No PII in QR', detail: 'Card stores only a revocable opaque UUID/token', tag: 'SEC' },
      { label: 'Lost Card Block', detail: 'Revoked cards fail server-side scan immediately', tag: 'RBAC' },
      { label: 'Scoped View', detail: 'Librarian sees active loans & fines — never marks or fees', tag: 'PRIVACY' },
    ],
    quickActions: ['Add Book Copy', 'Issue via QR', 'Process Return', 'View Overdue Fines'],
    showQrScannerSim: true,
  },
  teacher: {
    key: 'teacher',
    workspaceTitle: 'Teacher Faculty Portal',
    campusLabel: 'Alpha Public School · Faculty Suite',
    personaName: 'Meera Kulkarni (Demo)',
    personaRole: 'TEACHER · 4 Assigned Classes',
    bannerSummary: 'Access only your assigned classes, today’s timetable, attendance marking, homework, marks entry, and payslips.',
    metrics: [
      { label: 'Assigned Classes', value: '4', change: 'Grades 8A, 8B, 9A, 10A', tone: 'emerald' },
      { label: 'Today’s Periods', value: '5', change: 'Next: 8A Maths @ 10:15', tone: 'blue' },
      { label: 'Homework to Grade', value: '18', change: '2 new submissions', tone: 'amber' },
      { label: 'Leave Balance', value: '8 days', change: 'CL: 5 · SL: 3', tone: 'indigo' },
    ],
    barsTitle: 'Assigned Class Average Attendance (%)',
    bars: [
      { label: '8A Maths', value: 96, hint: '96%' },
      { label: '8B Maths', value: 92, hint: '92%' },
      { label: '9A Physics', value: 94, hint: '94%' },
      { label: '10A Maths', value: 97, hint: '97%' },
    ],
    tableTitle: 'Today’s Schedule & Evaluation Queue',
    tableSubtitle: 'Strictly scoped to authorized classes — no cross-teacher student leakage.',
    rows: [
      { id: 'PRD-1', title: '09:00 · Grade 8A Mathematics', subtitle: 'Linear Equations · 38 / 40 present', meta: 'Completed', status: 'Approved' },
      { id: 'PRD-2', title: '10:15 · Grade 9A Physics Lab', subtitle: 'Attendance register ready to mark', meta: 'Up Next', status: 'Pending', canDecide: true },
      { id: 'ASG-77', title: 'Grade 10A Algebra Worksheet #6', subtitle: '18 ungraded submissions · Due 27 Dec', meta: 'Evaluate', status: 'Pending', canDecide: true },
      { id: 'PAY-11', title: 'November 2026 Personal Payslip', subtitle: 'Verified & available for PDF download', meta: 'Self Only', status: 'Published' },
    ],
    highlightsTitle: 'Quick Classroom Tools',
    highlights: [
      { label: 'Published Only', detail: 'Timetable excludes draft schedules from other teachers', tag: 'SYNC' },
      { label: 'AI Question Helper', detail: 'Generate chapter-aligned practice quizzes in seconds', tag: 'AI' },
      { label: 'Smart ID Scan', detail: 'Scan student QR for instant attendance & academic lookup', tag: 'QR' },
    ],
    quickActions: ['Mark Attendance', 'Assign Homework', 'Enter Marks', 'Download Payslip'],
    showQrScannerSim: true,
  },
  student: {
    key: 'student',
    workspaceTitle: 'Student Web Portal',
    campusLabel: 'Alpha Public School · Grade 8 · Section A',
    personaName: 'Aarav Sharma (Demo)',
    personaRole: 'STUDENT · Self-Only Scope',
    bannerSummary: 'View your personal attendance, timetable, homework, published results, fee receipts, library books, and zero-PII Smart ID.',
    metrics: [
      { label: 'Attendance Rate', value: '94.2%', change: '113 / 120 days', tone: 'emerald' },
      { label: 'Term 1 Overall', value: '88.6%', change: 'Grade A1 · Rank #4', tone: 'blue' },
      { label: 'Library Books', value: '2 Active', change: 'Next due 02 Jan', tone: 'amber' },
      { label: 'Fee Balance', value: '₹6,500', change: 'Q3 instalment due', tone: 'indigo' },
    ],
    barsTitle: 'Term 1 Subject Scores (%)',
    bars: [
      { label: 'Maths', value: 94, hint: '94%' },
      { label: 'Science', value: 89, hint: '89%' },
      { label: 'English', value: 86, hint: '86%' },
      { label: 'Social', value: 82, hint: '82%' },
      { label: 'CS', value: 95, hint: '95%' },
      { label: 'Hindi', value: 85, hint: '85%' },
    ],
    tableTitle: 'My Homework, Notices & Receipts',
    tableSubtitle: 'Students can access strictly their own records; parents remain on the mobile app.',
    rows: [
      { id: 'HW-108', title: 'Mathematics · Linear Equations Ex 4.2', subtitle: 'Due 28 Dec 2026 · Upload PDF or image', meta: 'Pending', status: 'Pending' },
      { id: 'RES-T1', title: 'Term 1 Published Report Card', subtitle: 'Verified by Examination Controller', meta: '88.6%', status: 'Published' },
      { id: 'RCP-4410', title: 'Tuition Fee Receipt · Q2 Paid', subtitle: 'Amount: ₹13,500 · Razorpay verified', meta: 'Receipt', status: 'Paid' },
      { id: 'LIB-501', title: 'Concepts of Physics · Copy #B-402', subtitle: 'Central Library · Return by 02 Jan 2027', meta: 'Borrowed', status: 'Active' },
    ],
    highlightsTitle: 'Digital Smart ID Security',
    highlights: [
      { label: 'Opaque QR Token', detail: 'Zero personal data encoded inside the QR image', tag: 'ZERO-PII' },
      { label: 'Self-Only APIs', detail: 'Cannot query any classmate records or unpublished marks', tag: 'RBAC' },
      { label: 'Module Gated', detail: 'Controlled by student_web_portal flag in real tenant mode', tag: 'FLAG' },
    ],
    quickActions: ['View Timetable', 'Submit Homework', 'Download Report Card', 'Show Smart ID QR'],
    showSmartIdCard: true,
  },
};
