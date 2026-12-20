import { test, expect } from '@playwright/test';

/**
 * Builds a minimal Next.js App Router Flight/RSC payload so Playwright can
 * mock Server Action responses deterministically without a live DB or SMTP.
 */
function buildServerActionResponse(payload: Record<string, unknown>): string {
  return `0:{"a":"$@1","f":"","b":"mock-build"}\n1:${JSON.stringify(payload)}\n`;
}

test.describe('Auth OTP Modals & Landing Page E2E Regression Suite', () => {
  test('1. Login credentials form and non-dismissible Admin 2FA OTP modal (X-only close)', async ({ page }) => {
    await page.route('**/api/auth/login', async (route) => {
      const body = route.request().postDataJSON() as { email?: string; password?: string };
      expect(body.email).toBe('admin@greenvalley.edu');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          requiresOtp: true,
          challengeId: 'mock-challenge-id-001',
          emailHint: 'a***@greenvalley.edu',
          role: 'ADMIN',
        }),
      });
    });

    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /Login to/i })).toBeVisible();
    await expect(page.locator('#email-input')).toBeVisible();
    await expect(page.locator('#password-input')).toBeVisible();

    // If Turnstile site key is configured in the environment, its script/container is mounted
    if (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()) {
      await expect(page.locator('#cf-turnstile-script')).toBeAttached();
    }

    await page.fill('#email-input', 'admin@greenvalley.edu');
    await page.fill('#password-input', 'StrongPass#2026');
    await page.getByRole('button', { name: 'Log In' }).click();

    const otpDialog = page.getByRole('dialog', { name: 'Admin Verification' });
    await expect(otpDialog).toBeVisible();
    await expect(otpDialog).toContainText('a***@greenvalley.edu');
    await expect(otpDialog.locator('#otp-input')).toBeVisible();

    // Verify submit stays disabled until 6 numeric digits are entered
    const verifyBtn = otpDialog.getByRole('button', { name: /Verify & Sign In/i });
    await expect(verifyBtn).toBeDisabled();
    await otpDialog.locator('#otp-input').fill('12ab34');
    await expect(otpDialog.locator('#otp-input')).toHaveValue('1234');
    await expect(verifyBtn).toBeDisabled();

    // Clicking outside the modal (backdrop) must NOT dismiss it
    await otpDialog.click({ position: { x: 10, y: 10 } });
    await expect(otpDialog).toBeVisible();

    // Pressing Escape must NOT dismiss it
    await page.keyboard.press('Escape');
    await expect(otpDialog).toBeVisible();

    // Clicking the X button MUST cancel and close cleanly
    await otpDialog.getByRole('button', { name: 'Cancel login and close' }).click();
    await expect(otpDialog).toBeHidden();
  });

  test('2. Forgot password request OTP opens non-dismissible verification modal (X-only close)', async ({ page }) => {
    let serverActionCalls = 0;

    await page.route('**/login/forgot-password', async (route) => {
      const req = route.request();
      if (req.method() === 'POST' && req.headers()['next-action']) {
        serverActionCalls += 1;
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'text/x-component; charset=utf-8' },
          body: buildServerActionResponse({
            success: true,
            message: 'If an account exists with that email, a 6-digit verification code has been sent.',
            cooldownSeconds: 60,
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/login/forgot-password');
    await expect(page.getByRole('heading', { name: 'Account Recovery' })).toBeVisible();

    await page.fill('#email', 'principal@greenvalley.edu');
    await page.getByRole('button', { name: 'Send Verification Code' }).click();

    await expect.poll(() => serverActionCalls).toBe(1);

    const resetDialog = page.getByRole('dialog', { name: 'Password Reset Verification' });
    await expect(resetDialog).toBeVisible();
    await expect(resetDialog).toContainText('principal@greenvalley.edu');
    await expect(resetDialog.locator('#otp')).toBeVisible();
    await expect(resetDialog.locator('#newPassword')).toBeVisible();
    await expect(resetDialog.locator('#confirmPassword')).toBeVisible();

    // Clicking outside the modal (backdrop) must NOT dismiss it
    await resetDialog.click({ position: { x: 10, y: 10 } });
    await expect(resetDialog).toBeVisible();

    // Pressing Escape must NOT dismiss it
    await page.keyboard.press('Escape');
    await expect(resetDialog).toBeVisible();

    // Clicking the X button MUST cancel and close cleanly
    await resetDialog.getByRole('button', { name: 'Cancel password reset and close' }).click();
    await expect(resetDialog).toBeHidden();
  });

  test('3. Landing pricing 3 tiers, White-Label quote modal dismiss behavior, and /api/contact submission', async ({ page }) => {
    const submittedPayloads: Record<string, unknown>[] = [];

    await page.route('**/api/contact', async (route) => {
      if (route.request().method() === 'POST') {
        submittedPayloads.push(route.request().postDataJSON() as Record<string, unknown>);
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/');
    const pricing = page.locator('#pricing');
    await pricing.scrollIntoViewIfNeeded();

    // 3 tiers with Coming Soon pricing
    await expect(pricing.getByRole('heading', { name: /ALPHA EDU HUB LITE/i })).toBeVisible();
    await expect(pricing.getByRole('heading', { name: /ALPHA EDU HUB PRIME/i })).toBeVisible();
    await expect(pricing.getByRole('heading', { name: /WHITE LABEL/i })).toBeVisible();
    await expect(pricing.getByText('Coming Soon')).toHaveCount(3);

    const requestQuoteBtn = pricing.getByRole('button', { name: 'Request a Quote' });
    const quoteDialog = page.getByRole('dialog', { name: 'Request White Label Quote' });

    // Open and close via Escape
    await requestQuoteBtn.click();
    await expect(quoteDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(quoteDialog).toBeHidden();

    // Open and close via backdrop click
    await requestQuoteBtn.click();
    await expect(quoteDialog).toBeVisible();
    await page.mouse.click(10, 10);
    await expect(quoteDialog).toBeHidden();

    // Open, fill form, and submit to mocked /api/contact
    await requestQuoteBtn.click();
    await expect(quoteDialog).toBeVisible();
    await quoteDialog.getByPlaceholder('e.g. Apex Global Academy').fill('Horizon Public School');
    await quoteDialog.getByPlaceholder('Your Name').fill('Kavita Nair');
    await quoteDialog.locator('select').selectOption('1000-3000');
    await quoteDialog.getByPlaceholder('principal@school.edu').fill('kavita@horizon.edu.in');
    await quoteDialog.getByPlaceholder('+91 98765 43210').fill('+91 98220 12345');
    await quoteDialog.getByPlaceholder(/Custom domain requirements/i).fill('Need CBSE grading setup.');
    await quoteDialog.getByRole('button', { name: 'Submit Request' }).click();

    await expect(quoteDialog.getByText('Quotation Request Received!')).toBeVisible();
    expect(submittedPayloads).toHaveLength(1);
    const submittedPayload = submittedPayloads[0];
    expect(submittedPayload).toMatchObject({
      name: 'Kavita Nair',
      schoolName: 'Horizon Public School',
      email: 'kavita@horizon.edu.in',
      phone: '+91 98220 12345',
    });
    expect(String(submittedPayload.message ?? '')).toContain('1000-3000');

    await quoteDialog.getByRole('button', { name: 'Done' }).click();
    await expect(quoteDialog).toBeHidden();
  });

  test('4. Landing testimonials carousel dot navigation scrolls horizontally without vertical page jump', async ({ page }) => {
    await page.goto('/');
    const testimonials = page.locator('#testimonials');
    const slide3Dot = testimonials.getByRole('button', { name: 'Go to slide 3' });
    const slide1Dot = testimonials.getByRole('button', { name: 'Go to slide 1' });

    await page.waitForLoadState('networkidle');
    await expect(testimonials.getByRole('heading', { name: /10,000\+ school leaders/i })).toBeAttached();

    // Jump straight to the top of #testimonials so both header and dots fit in viewport without Playwright auto-scroll
    await page.evaluate(() => {
      const section = document.getElementById('testimonials');
      if (section) {
        window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY - 56, behavior: 'instant' });
      }
    });
    await page.waitForTimeout(400);
    await expect(slide3Dot).toBeVisible();
    await expect(slide1Dot).toBeVisible();

    const track = testimonials.locator('div.overflow-x-auto').first();
    const initialScrollLeft = await track.evaluate((el) => el.scrollLeft);
    const snap = () =>
      page.evaluate(() => {
        const s = document.getElementById('testimonials');
        return {
          y: Math.round(window.scrollY),
          h: document.documentElement.scrollHeight,
          top: s ? Math.round(s.getBoundingClientRect().top) : -1,
        };
      });

    // Click the real dot pixels directly so Playwright's scrollIntoViewIfNeeded() cannot mask or inject vertical jumps
    const clickDot = async (dot: typeof slide3Dot) => {
      const box = await dot.boundingBox();
      if (!box) throw new Error('Carousel dot is not visible in viewport');
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    };

    const before3 = await snap();
    await clickDot(slide3Dot);
    await expect
      .poll(async () => track.evaluate((el) => el.scrollLeft), { timeout: 5000 })
      .toBeGreaterThan(initialScrollLeft + 100);
    await page.waitForTimeout(600);
    const after3 = await snap();
    expect(
      Math.abs(after3.y - before3.y),
      `slide 3 vertical jump: before=${JSON.stringify(before3)} after=${JSON.stringify(after3)}`
    ).toBeLessThanOrEqual(5);

    const before1 = await snap();
    await clickDot(slide1Dot);
    await expect
      .poll(async () => track.evaluate((el) => el.scrollLeft), { timeout: 5000 })
      .toBeLessThan(100);
    await page.waitForTimeout(600);
    const after1 = await snap();
    expect(
      Math.abs(after1.y - before1.y),
      `slide 1 vertical jump: before=${JSON.stringify(before1)} after=${JSON.stringify(after1)}`
    ).toBeLessThanOrEqual(5);
  });
});
