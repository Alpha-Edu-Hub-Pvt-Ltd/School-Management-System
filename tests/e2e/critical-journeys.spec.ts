import { test, expect, type BrowserContext } from '@playwright/test';
import { createSessionToken as createRootJwt } from '../../src/lib/jwt';
import { createSessionToken as createInstToken } from '../../src/lib/auth/session';
import { Role } from '../../src/types';

const TENANT_ID = '11111111-1111-4111-8111-111111111111';

async function attachAuthCookies(
  context: BrowserContext,
  opts: {
    role: 'SUPER_ADMIN' | 'ADMIN' | 'TEACHER' | 'STUDENT';
    userId: string;
    email: string;
    name: string;
    tenantId: string | null;
  }
) {
  const rootToken = await createRootJwt(
    {
      sub: opts.userId,
      tenantId: opts.tenantId,
      role: Role[opts.role],
      email: opts.email,
      firstName: opts.name.split(' ')[0] || 'User',
      lastName: opts.name.split(' ').slice(1).join(' ') || 'Portal',
      mustChangePassword: false,
    },
    '2h'
  );

  const instRole =
    opts.role === 'SUPER_ADMIN'
      ? 'super_admin'
      : opts.role === 'ADMIN'
      ? 'institution_admin'
      : opts.role === 'TEACHER'
      ? 'faculty'
      : 'student';

  const alphaToken = await createInstToken({
    userId: opts.userId,
    name: opts.name,
    email: opts.email,
    role: instRole,
    institutionId: opts.tenantId || undefined,
    institutionName: 'Green Valley Public School',
    issuedAt: Date.now(),
    expiresAt: Date.now() + 2 * 60 * 60 * 1000,
  });

  await context.addCookies([
    {
      name: 'session_token',
      value: rootToken,
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
    {
      name: 'alpha_session',
      value: alphaToken,
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
}

test.describe('Alpha Edu Hub Critical E2E User Journeys', () => {
  test('1. Login validation & retired student web portal redirect to mobile app notice', async ({ page, context }) => {
    await page.route('**/api/auth/login', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: 'Invalid email or password.' }),
      });
    });

    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /Login to/i })).toBeVisible();

    await page.fill('#email-input', 'teacher@greenvalley.edu');
    await page.fill('#password-input', 'WrongPassword123');
    await page.getByRole('button', { name: 'Log In' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Invalid email or password.' })
    ).toBeVisible();

    // Student cookie visiting retired /new-student web dashboard redirects to /login?studentApp=1
    await attachAuthCookies(context, {
      role: 'STUDENT',
      userId: '55555555-5555-4555-8555-555555555555',
      email: 'student@greenvalley.edu',
      name: 'Aarav Sharma',
      tenantId: TENANT_ID,
    });

    await page.goto('/new-student');
    await expect(page).toHaveURL(/\/login\?studentApp=1/);
    await expect(page.getByRole('status')).toContainText('Use the Mobile App for Student Dashboard');
  });

  test('2. Public contact lead submission submits payload to /api/contact and renders confirmation', async ({ page }) => {
    let capturedBody: Record<string, any> | null = null;
    await page.route('**/api/contact', async (route) => {
      if (route.request().method() === 'POST') {
        capturedBody = route.request().postDataJSON();
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            inquiryId: '77777777-7777-4777-8777-777777777777',
            message: 'Inquiry submitted successfully.',
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/contact');
    await expect(page.getByRole('heading', { name: /Send an Inquiry/i })).toBeVisible();

    await page.fill('input[name="name"]', 'Dr. Meera Nair');
    await page.fill('input[name="school"]', 'St. Xavier Academy');
    await page.fill('input[name="email"]', 'meera@stxavier.edu.in');
    await page.fill('input[name="phone"]', '+91 98111 22334');
    await page.fill('textarea[name="message"]', 'Requesting multi-campus demo for 1800 students.');
    await page.getByRole('button', { name: /Send Message/i }).click();

    await expect(page.getByRole('heading', { name: 'Inquiry Received' })).toBeVisible();
    expect(capturedBody).toMatchObject({
      name: 'Dr. Meera Nair',
      school: 'St. Xavier Academy',
      email: 'meera@stxavier.edu.in',
    });
  });

  test('3. Institution Admin students directory and classes configuration flow', async ({ page, context }) => {
    await attachAuthCookies(context, {
      role: 'ADMIN',
      userId: '22222222-2222-4222-8222-222222222222',
      email: 'admin@greenvalley.edu',
      name: 'Principal Verma',
      tenantId: TENANT_ID,
    });

    const mockClasses = [
      {
        id: 'c1000000-0000-4000-8000-000000000001',
        class_grade: 'Class 10',
        section: 'A',
        class_label: 'Class 10-A',
        academic_year: '2026-2027',
        subjects: ['Mathematics', 'Science'],
        homeroom_teacher_name: 'Ritu Sen',
      },
    ];

    await page.route('**/api/institution/data**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          institution: {
            id: TENANT_ID,
            name: 'Green Valley Public School',
            slug: 'green-valley',
            status: 'active',
            plan_id: 'professional',
          },
          stats: { studentCount: 1, staffCount: 1, classesCount: 1, todayAttendance: '96%', feeCollected: '₹24,000' },
          schedules: [],
          notices: [],
        }),
      });
    });

    await page.route('**/api/institution/support**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, tickets: [] }) });
    });

    await page.route('**/api/institution/students**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          students: [
            {
              id: 's1000000-0000-4000-8000-000000000001',
              student_code: 'STU-2026-001',
              full_name: 'Kabir Mehta',
              class_grade: 'Class 10',
              section: 'A',
              roll_number: '12',
              parent_name: 'Sanjay Mehta',
              parent_phone: '+91 98222 11000',
              fee_status: 'paid',
              status: 'active',
              attendance_percentage: 97,
            },
          ],
        }),
      });
    });

    await page.route('**/api/institution/classes**', async (route) => {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON();
        mockClasses.push({
          id: 'c1000000-0000-4000-8000-000000000002',
          class_grade: 'Class 9',
          section: 'A',
          class_label: 'Class 9-A',
          academic_year: '2026-2027',
          subjects: [],
          homeroom_teacher_name: '',
        });
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, action: body.action, createdCount: 1 }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          classes: mockClasses,
          students: [],
          staff: [],
          enrollments: [],
          subjects: [],
        }),
      });
    });

    await page.goto('/institution/students');
    await expect(page.getByText('Kabir Mehta').first()).toBeVisible();
    await expect(page.getByText('STU-2026-001').first()).toBeVisible();

    await page.goto('/institution/classes');
    await expect(page.getByText('Class 10').first()).toBeVisible();
    await page.getByRole('button', { name: 'Add Grades / Sections' }).click();
    await expect(page.getByRole('heading', { name: /^Add Grades/ })).toBeVisible();
    await page.getByRole('button', { name: 'Class 9', exact: true }).click();
    const write = page.waitForRequest((request) =>
      request.method() === 'POST' && new URL(request.url()).pathname === '/api/institution/classes'
    );
    await page.getByRole('button', { name: 'Add Grades', exact: true }).click();
    expect((await write).postDataJSON().action).toBe('configure_grades');
    await expect(page.getByRole('heading', { name: /^Add Grades/ })).toBeHidden();
  });

  test('4. Teacher portal attendance roll call and marks entry workspace', async ({ page, context }) => {
    await attachAuthCookies(context, {
      role: 'TEACHER',
      userId: '33333333-3333-4333-8333-333333333333',
      email: 'ritu@greenvalley.edu',
      name: 'Ritu Sen',
      tenantId: TENANT_ID,
    });

    await page.route('**/api/teacher/dashboard**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          teacher: {
            id: '33333333-3333-4333-8333-333333333333',
            full_name: 'Ritu Sen',
            designation: 'Senior Mathematics Teacher',
            department: 'Mathematics',
            staff_code: 'FAC-2026-001',
            email: 'ritu@greenvalley.edu',
          },
          classes: [
            {
              id: 'c1',
              name: 'Class 10 - A',
              class_grade: 'Class 10',
              section: 'A',
              subject: 'Mathematics',
              students_count: 1,
            },
          ],
          students: [
            {
              id: 'stu1',
              full_name: 'Ananya Rao',
              student_code: 'STU-2026-014',
              roll_number: '04',
              class_grade: 'Class 10',
              section: 'A',
            },
          ],
          notices: [],
          schedules: [],
          stats: { todayPeriods: 4, averageAttendance: '96%' },
        }),
      });
    });

    await page.route('**/api/teacher/timetable**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, timetable: [] }) });
    });

    await page.route('**/api/teacher/assignments**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, assignments: [] }) });
    });

    await page.goto('/teacher');
    await expect(page.getByText('Ritu Sen').first()).toBeVisible();

    await page.getByRole('button', { name: /Attendance Roll Call/i }).click();
    await expect(page.getByText('Ananya Rao').first()).toBeVisible();

    await page.getByRole('button', { name: /Marks & Grades/i }).click();
    await expect(page.getByText(/Marks|Exam|Evaluation/i).first()).toBeVisible();
  });

  test('5. Super Admin billing ledger, subscription tiers, and website contact leads flow', async ({ page, context }) => {
    await attachAuthCookies(context, {
      role: 'SUPER_ADMIN',
      userId: '99999999-9999-4999-8999-999999999999',
      email: 'anupamyadav6477@gmail.com',
      name: 'Anupam Yadav',
      tenantId: null,
    });

    const leadRow = {
      id: '88888888-8888-4888-8888-888888888888',
      name: 'Rohan Kulkarni',
      school_name: 'Horizon International School',
      email: 'rohan@horizon.edu.in',
      phone: '+91 99000 12345',
      message: 'Need quote for 900 students.',
      status: 'new',
      created_at: new Date().toISOString(),
    };

    await page.route('**/api/dashboard**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          stats: {
            totalInstitutions: 1,
            activeInstitutions: 1,
            totalStudents: 120,
            totalStaff: 18,
            monthlyRevenue: 14999,
            pendingApprovals: 0,
            openSupportTickets: 0,
          },
          growthSeries: [],
          activities: [],
          recentInstitutions: [
            {
              id: TENANT_ID,
              name: 'Green Valley Public School',
              domain: 'green-valley.alphaeduhub.in',
              plan_id: 'professional',
              student_count: 120,
              monthly_fee: 14999,
              payment_status: 'paid',
              status: 'active',
            },
          ],
        }),
      });
    });

    await page.route('**/api/institutions**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          institutions: [
            {
              id: TENANT_ID,
              name: 'Green Valley Public School',
              slug: 'green-valley',
              domain: 'green-valley.alphaeduhub.in',
              location: 'Bengaluru, Karnataka',
              plan_id: 'professional',
              student_count: 120,
              staff_count: 18,
              monthly_fee: 14999,
              payment_status: 'paid',
              status: 'active',
              created_at: new Date().toISOString(),
            },
          ],
        }),
      });
    });

    await page.route('**/api/subscriptions**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          plans: [
            { id: 'starter', name: 'Starter', monthly_price: 5999, student_limit: 500, staff_limit: 40, features: ['Core Suite'] },
            { id: 'professional', name: 'Professional', monthly_price: 14999, student_limit: 2500, staff_limit: 180, features: ['Full Suite'] },
          ],
        }),
      });
    });

    await page.route('**/api/onboarding**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, pending: [], meetings: [] }),
      });
    });

    await page.route('**/api/contact**', async (route) => {
      if (route.request().method() === 'PATCH') {
        const body = route.request().postDataJSON();
        leadRow.status = body.status;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, inquiry: { ...leadRow } }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, inquiries: [leadRow], openCount: 1 }),
      });
    });

    await page.goto('/new-superadmin');
    await expect(page.getByText('Platform Overview').first()).toBeVisible();

    await page.getByRole('button', { name: /Subscription Tiers/i }).click();
    await expect(page.getByRole('heading', { name: 'Campus Subscription Contracts' })).toBeVisible();
    const contract = page.getByRole('row', { name: /Green Valley Public School/ });
    await expect(contract.getByRole('cell', { name: /₹14,999 monthly/ })).toBeVisible();

    await page.getByRole('button', { name: /Billing & Revenue/i }).click();
    await expect(page.getByText('Invoices & Receipts')).toBeVisible();

    await page.getByRole('button', { name: /Tenant Onboarding/i }).click();
    await page.getByRole('button', { name: /Website Contact Leads/i }).click();
    await expect(page.getByText('Horizon International School')).toBeVisible();
    await page.getByRole('button', { name: 'Close Lead' }).click();
    await expect(page.getByRole('button', { name: 'Reopen Lead' })).toBeVisible();
  });
});
