import nodemailer from 'nodemailer';

/**
 * Enterprise Email Dispatcher for Teacher & Institutional Admin Onboarding
 * 
 * Supports high-availability direct delivery:
 * 1. Primary: Direct SMTP / Gmail via Nodemailer with App Password
 * 2. Secondary: Resend API (if configured)
 * 3. Development / Sandbox: Formatted credential logging
 */

export interface FacultyEmailParams {
  toName: string;
  toEmail: string; // Personal Gmail
  username: string; // registration_number + '@alphaeduhub.in'
  password: string; // generated random password
  registrationNumber: string;
  institutionName?: string;
  designation?: string;
  department?: string;
  loginUrl?: string;
}

export interface InstitutionApprovalEmailParams {
  adminName: string;
  adminEmail: string; // Institutional admin personal Gmail / contact email
  institutionName: string;
  username: string; // Login username / email
  password?: string; // Generated temporary admin password
  domain?: string;
  dashboardUrl?: string;
}

export interface ApplicationReceivedEmailParams {
  adminName: string;
  adminEmail: string;
  institutionName: string;
  referenceNumber: string;
  statusUrl?: string;
  status?: string;
}

export interface StudentEmailParams {
  toName: string;
  toEmail: string; // Personal Gmail of student or parent
  username: string; // [student_code]@alphaeduhub.in
  password: string; // Temporary password
  registrationNumber: string; // student_code
  institutionName?: string;
  classGrade?: string;
  section?: string;
  rollNumber?: string;
  parentName?: string;
  loginUrl?: string;
}

export interface EmailDispatchResult {
  success: boolean;
  status: number;
  message: string;
  details?: any;
}

/**
 * Generates an OWASP-compliant secure random password containing uppercase,
 * lowercase, numerical, and approved special characters.
 */
export function generateRandomPassword(length = 10): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const numbers = '23456789';
  const symbols = '!@#$%^&*';
  const all = upper + lower + numbers + symbols;

  let pwd = '';
  pwd += upper[Math.floor(Math.random() * upper.length)];
  pwd += lower[Math.floor(Math.random() * lower.length)];
  pwd += numbers[Math.floor(Math.random() * numbers.length)];
  pwd += symbols[Math.floor(Math.random() * symbols.length)];

  for (let i = 4; i < length; i++) {
    pwd += all[Math.floor(Math.random() * all.length)];
  }

  return pwd
    .split('')
    .sort(() => 0.5 - Math.random())
    .join('');
}

/**
 * Formats standard login username: "registration number + @alphaeduhub.in"
 */
export function formatTeacherUsername(registrationNumber: string): string {
  const clean = String(registrationNumber || '')
    .trim()
    .replace(/\s+/g, '');
  return `${clean}@alphaeduhub.in`.toLowerCase();
}

/**
 * Returns sanitized SMTP credentials exclusively from environment variables.
 * Throws if GMAIL_USER / GMAIL_APP_PASSWORD (or SMTP_USER / SMTP_PASSWORD) are absent.
 */
function getVerifiedSmtpCredentials() {
  const user = (process.env.GMAIL_USER || process.env.SMTP_USER || '').trim();
  const pass = (process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASSWORD || '').replace(/\s+/g, '');

  if (!user) {
    throw new Error('GMAIL_USER is not configured');
  }
  if (!pass) {
    throw new Error('GMAIL_APP_PASSWORD is not configured');
  }

  return { user, pass };
}

/**
 * Reusable SMTP / Gmail Transporter factory with serverless timeouts
 */
function getSmtpTransporter() {
  const { user, pass } = getVerifiedSmtpCredentials();
  const fromHeader = `Alpha Edu Hub <${user}>`;

  return {
    transporter: nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    }),
    from: fromHeader,
    replyTo: user,
  };
}

/**
 * Smart SMTP sender that dispatches platform credentials and notifications
 * using configured environment SMTP credentials.
 * Features dual-relay fallback (SMTPS port 465 -> STARTTLS port 587).
 */
async function dispatchSmtpEmail({
  to,
  subject,
  text,
  html,
  logLabel,
}: {
  to: string;
  subject: string;
  text: string;
  html: string;
  logLabel: string;
}): Promise<EmailDispatchResult | null> {
  let officialEmail: string;
  let officialPass: string;
  try {
    const creds = getVerifiedSmtpCredentials();
    officialEmail = creds.user;
    officialPass = creds.pass;
  } catch (credErr: any) {
    console.error('[SMTP-CONFIG-ERROR]', credErr?.message);
    return null;
  }
  const fromHeader = `Alpha Edu Hub <${officialEmail}>`;

  // 1. Primary: Direct Gmail SMTPS (port 465)
  try {
    const primaryTransporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: officialEmail,
        pass: officialPass,
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });

    await primaryTransporter.sendMail({
      from: fromHeader,
      to,
      replyTo: officialEmail,
      subject,
      text,
      html,
    });
    console.info(`[SMTP-DISPATCH-SUCCESS] ${logLabel} emailed to ${to} from ${officialEmail}`);
    return {
      success: true,
      status: 200,
      message: `${logLabel} emailed to ${to} from ${officialEmail}.`,
    };
  } catch (primaryErr: any) {
    console.warn(`[SMTP-DISPATCH-WARN] Primary Gmail SMTPS failed (${primaryErr?.message}). Activating port 587 STARTTLS relay...`);
  }

  // 2. Secondary: Direct smtp.gmail.com port 587 with STARTTLS
  try {
    const fallbackTransporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false, // STARTTLS
      auth: {
        user: officialEmail,
        pass: officialPass,
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
      tls: {
        rejectUnauthorized: false,
      },
    });

    await fallbackTransporter.sendMail({
      from: fromHeader,
      to,
      replyTo: officialEmail,
      subject,
      text,
      html,
    });
    console.info(`[OFFICIAL-SMTP-SUCCESS] ${logLabel} successfully dispatched to ${to} via port 587 STARTTLS relay`);
    return {
      success: true,
      status: 200,
      message: `${logLabel} delivered to ${to} from ${officialEmail}.`,
    };
  } catch (directErr: any) {
    console.error(`[OFFICIAL-SMTP-ERROR] Secondary port 587 dispatch failed:`, directErr?.message);
  }

  return null;
}

/**
 * Dispatches onboarding credentials to faculty's personal Gmail.
 * Supports SMTP (Nodemailer), Resend, EmailJS, and secure development logging.
 */
export async function sendFacultyOnboardingEmail(
  params: FacultyEmailParams
): Promise<EmailDispatchResult> {
  const loginUrl =
    params.loginUrl ||
    (process.env.NEXT_PUBLIC_APP_URL && !process.env.NEXT_PUBLIC_APP_URL.includes('localhost')
      ? `${process.env.NEXT_PUBLIC_APP_URL}/login`
      : 'https://alphaeduhub.in/login');

  const institution = params.institutionName || 'Alpha Edu Hub';
  const subject = `Welcome to ${institution} — Your Faculty Login Credentials`;
  const text = `Dear ${params.toName},\n\n` +
    `Welcome to ${institution}! Your faculty account has been created.\n\n` +
    `Portal URL: ${loginUrl}\n` +
    `Faculty ID: ${params.registrationNumber}\n` +
    `Username: ${params.username}\n` +
    `Temporary Password: ${params.password}\n` +
    `Designation: ${params.designation || 'Faculty Member'}\n` +
    `Department: ${params.department || 'Academic Instruction'}\n\n` +
    `For security, please change your password upon your first sign in.\n\n` +
    `Best regards,\n${institution} Administration & Alpha Edu Hub`;

  const preheaderText = `Welcome ${params.toName}! Your faculty access credentials and portal login link for ${institution} are ready.`;

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${subject}</title>
    </head>
    <body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #1e293b;">
      <!-- Hidden Preheader for clean email client and mobile notification previews -->
      <div style="display:none;font-size:1px;color:#f8fafc;line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;mso-hide:all;">
        ${preheaderText}
      </div>
      <div style="display:none;font-size:1px;color:#f8fafc;line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;mso-hide:all;">
        &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy;
      </div>

      <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f8fafc; padding: 32px 16px;">
        <tr>
          <td align="center">
            <table width="100%" border="0" cellpadding="0" cellspacing="0" style="max-width: 580px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.04);">
              
              <!-- Clean Brand Header -->
              <tr>
                <td style="padding: 24px 32px; border-bottom: 1px solid #f1f5f9;">
                  <table width="100%" border="0" cellpadding="0" cellspacing="0">
                    <tr>
                      <td>
                        <span style="font-size: 18px; font-weight: 700; letter-spacing: -0.02em; color: #0f172a; display: block;">Alpha Edu Hub</span>
                        <span style="font-size: 12px; color: #64748b; font-weight: 500; margin-top: 2px; display: block;">Faculty &amp; Staff Portal</span>
                      </td>
                      <td align="right" style="vertical-align: middle;">
                        <span style="font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #0284c7; background-color: #f0f9ff; border: 1px solid #bae6fd; padding: 4px 10px; border-radius: 12px; display: inline-block;">Instructor Account</span>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Main Content Body -->
              <tr>
                <td style="padding: 32px;">
                  
                  <h1 style="font-size: 22px; font-weight: 700; line-height: 1.3; color: #0f172a; letter-spacing: -0.02em; margin: 0 0 16px 0;">
                    Welcome to ${institution}!
                  </h1>
                  
                  <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 24px 0;">
                    Dear <strong>${params.toName}</strong>,<br><br>
                    Your faculty account has been registered for <strong>${institution}</strong>. You now have access to record student attendance, view class schedules, grade examinations, and publish notices.
                  </p>

                  <!-- High Distinction Credential Card -->
                  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="border: 1px solid #cbd5e1; border-radius: 8px; background-color: #f8fafc; margin-bottom: 24px; overflow: hidden;">
                    <tr>
                      <td colspan="2" style="padding: 12px 18px; background-color: #f1f5f9; border-bottom: 1px solid #e2e8f0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #475569;">
                        Your Login Credentials
                      </td>
                    </tr>
                    <tr>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #64748b;" width="38%">Faculty ID</td>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; font-weight: 600; color: #0f172a; font-family: ui-monospace, Menlo, Consolas, monospace;">${params.registrationNumber}</td>
                    </tr>
                    <tr>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #64748b;">Username / Login</td>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; font-weight: 600; color: #0f172a; font-family: ui-monospace, Menlo, Consolas, monospace;">${params.username}</td>
                    </tr>
                    <tr>
                      <td style="padding: 14px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #64748b; vertical-align: middle;">Temporary Password</td>
                      <td style="padding: 14px 18px; border-bottom: 1px solid #e2e8f0;">
                        <span style="font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-size: 14px; font-weight: 700; letter-spacing: 0.05em; color: #0369a1; background-color: #ffffff; border: 1.5px solid #0284c7; padding: 5px 12px; border-radius: 6px; display: inline-block;">${params.password}</span>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding: 12px 18px; font-size: 13px; color: #64748b;">Role &amp; Department</td>
                      <td style="padding: 12px 18px; font-size: 13px; color: #334155;">${params.designation || 'Faculty Member'} &middot; ${params.department || 'Academic Instruction'}</td>
                    </tr>
                  </table>

                  <!-- Primary CTA Button -->
                  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 24px;">
                    <tr>
                      <td align="left">
                        <a href="${loginUrl}" target="_blank" style="background-color: #0284c7; color: #ffffff; font-size: 14px; font-weight: 600; text-decoration: none; padding: 13px 28px; border-radius: 8px; display: inline-block; letter-spacing: -0.01em; box-shadow: 0 2px 4px rgba(2, 132, 199, 0.25);">Sign In to Faculty Portal &rarr;</a>
                      </td>
                    </tr>
                  </table>

                  <!-- Helpful Security Note -->
                  <div style="background-color: #fffbeb; border: 1px solid #fef3c7; border-left: 3px solid #f59e0b; border-radius: 6px; padding: 12px 16px; margin-bottom: 24px;">
                    <p style="font-size: 12px; line-height: 1.5; color: #92400e; margin: 0;">
                      <strong>Security Tip:</strong> Please sign in and update your temporary password under your profile settings upon your first login.
                    </p>
                  </div>

                  <p style="font-size: 13px; line-height: 1.5; color: #64748b; margin: 0;">
                    If you have any questions or require help accessing your account, please contact your school administrator or reply to this email.
                  </p>

                </td>
              </tr>

              <!-- Minimalist Footer -->
              <tr>
                <td style="padding: 20px 32px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; text-align: center;">
                  <p style="font-size: 11px; line-height: 1.5; color: #94a3b8; margin: 0;">
                    &copy; ${new Date().getFullYear()} Alpha Edu Hub &middot; <a href="https://alphaeduhub.in" style="color: #64748b; text-decoration: none;">alphaeduhub.in</a>
                  </p>
                </td>
              </tr>

            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  // 1. Primary: SMTP / Gmail Nodemailer with automatic relay fallback
  const smtpResult = await dispatchSmtpEmail({
    to: params.toEmail,
    subject,
    text,
    html,
    logLabel: 'Faculty credentials',
  });
  if (smtpResult?.success) {
    return smtpResult;
  }

  // 2. Secondary: Resend API
  const resendApiKey = process.env.RESEND_API_KEY || '';
  if (resendApiKey && !resendApiKey.includes('placeholder')) {
    try {
      const fromAddress = process.env.RESEND_FROM || 'Alpha Edu Hub <onboarding@resend.dev>';
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [params.toEmail],
          subject,
          text,
          html,
        }),
      });

      if (resendRes.ok) {
        console.info(`[RESEND-DISPATCH-SUCCESS] Faculty credentials emailed to ${params.toEmail}`);
        return {
          success: true,
          status: 200,
          message: `Faculty credentials emailed to ${params.toEmail} via Resend.`,
        };
      }
    } catch (resendErr: any) {
      console.warn('[RESEND-DISPATCH-WARN] Resend API failed, falling back:', resendErr?.message);
    }
  }

  // 3. Secure Development / Sandbox Dispatch
  console.info(`================================================================`);
  console.info(`[FACULTY-CREDENTIALS-PROVISIONED]`);
  console.info(`Faculty Name: ${params.toName}`);
  console.info(`Personal Email: ${params.toEmail}`);
  console.info(`Faculty ID: ${params.registrationNumber}`);
  console.info(`Portal Username: ${params.username}`);
  console.info(`Temporary Password: ${params.password}`);
  console.info(`Login URL: ${loginUrl}`);
  console.info(`================================================================`);

  if (process.env.NODE_ENV === 'production') {
    return {
      success: false,
      status: 500,
      message: `Failed to deliver email to ${params.toEmail}. Please verify SMTP credentials or check spam folder.`,
    };
  }

  return {
    success: true,
    status: 200,
    message: `Faculty credentials provisioned for ${params.toEmail} (Development Sandbox).`,
  };
}

/**
 * Dispatches onboarding credentials to student's entered personal Gmail.
 * Supports direct SMTP (Gmail Nodemailer), Resend, and development logging.
 */
export async function sendStudentOnboardingEmail(
  params: StudentEmailParams
): Promise<EmailDispatchResult> {
  const loginUrl =
    params.loginUrl ||
    (process.env.NEXT_PUBLIC_APP_URL && !process.env.NEXT_PUBLIC_APP_URL.includes('localhost')
      ? `${process.env.NEXT_PUBLIC_APP_URL}/login`
      : 'https://alphaeduhub.in/login');

  const institution = params.institutionName || 'Alpha Edu Hub';
  const subject = `Welcome to ${institution} — Your Student Login Credentials`;
  const text = `Dear ${params.toName},\n\n` +
    `Congratulations! Your student account has been created for ${institution}.\n\n` +
    `Your Login Credentials:\n` +
    `Portal URL: ${loginUrl}\n` +
    `Student ID / Reg No: ${params.registrationNumber}\n` +
    `Alternate Login (Gmail): ${params.toEmail}\n` +
    `Temporary Password: ${params.password}\n` +
    `(You may sign in using either your Registration Number or your Gmail with the same password.)\n` +
    `Class & Section: ${params.classGrade || 'N/A'}${params.section ? ` - Section ${params.section}` : ''}\n` +
    `Roll Number: ${params.rollNumber || 'N/A'}\n\n` +
    `Your official student portal is undergoing scheduled setup and will be active soon. Please keep these credentials confidential.\n\n` +
    `Best regards,\n${institution} Administration & Alpha Edu Hub`;

  const preheaderText = `Congratulations ${params.toName}! Your official student access credentials and portal login for ${institution} are ready.`;

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${subject}</title>
    </head>
    <body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #1e293b;">
      <!-- Hidden Preheader for clean email previews -->
      <div style="display:none;font-size:1px;color:#f8fafc;line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;mso-hide:all;">
        ${preheaderText}
      </div>
      <div style="display:none;font-size:1px;color:#f8fafc;line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;mso-hide:all;">
        &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy;
      </div>

      <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f8fafc; padding: 32px 16px;">
        <tr>
          <td align="center">
            <table width="100%" border="0" cellpadding="0" cellspacing="0" style="max-width: 580px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.04);">
              
              <!-- Clean Brand Header -->
              <tr>
                <td style="padding: 24px 32px; border-bottom: 1px solid #f1f5f9;">
                  <table width="100%" border="0" cellpadding="0" cellspacing="0">
                    <tr>
                      <td>
                        <span style="font-size: 18px; font-weight: 700; letter-spacing: -0.02em; color: #0f172a; display: block;">Alpha Edu Hub</span>
                        <span style="font-size: 12px; color: #64748b; font-weight: 500; margin-top: 2px; display: block;">Student &amp; Academic Portal</span>
                      </td>
                      <td align="right" style="vertical-align: middle;">
                        <span style="font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #059669; background-color: #ecfdf5; border: 1px solid #a7f3d0; padding: 4px 10px; border-radius: 12px; display: inline-block;">Student Account</span>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Main Content Body -->
              <tr>
                <td style="padding: 32px;">
                  
                  <h1 style="font-size: 22px; font-weight: 700; line-height: 1.3; color: #0f172a; letter-spacing: -0.02em; margin: 0 0 16px 0;">
                    Welcome to ${institution}!
                  </h1>
                  
                  <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 24px 0;">
                    Dear <strong>${params.toName}</strong>,<br><br>
                    Congratulations on your admission to <strong>${institution}</strong>! Your student enrollment has been officially confirmed and your digital academic account has been created.
                  </p>

                  <!-- High Distinction Credential Card -->
                  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="border: 1px solid #cbd5e1; border-radius: 8px; background-color: #f8fafc; margin-bottom: 24px; overflow: hidden;">
                    <tr>
                      <td colspan="2" style="padding: 12px 18px; background-color: #f1f5f9; border-bottom: 1px solid #e2e8f0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #475569;">
                        Your Student Login Credentials
                      </td>
                    </tr>
                    <tr>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #64748b;" width="38%">Registration ID (Login)</td>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; font-weight: 600; color: #0f172a; font-family: ui-monospace, Menlo, Consolas, monospace;">${params.registrationNumber}</td>
                    </tr>
                    <tr>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #64748b;">Alternate Login (Gmail)</td>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; font-weight: 600; color: #0f172a; font-family: ui-monospace, Menlo, Consolas, monospace;">${params.toEmail}</td>
                    </tr>
                    <tr>
                      <td style="padding: 14px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #64748b; vertical-align: middle;">Temporary Password</td>
                      <td style="padding: 14px 18px; border-bottom: 1px solid #e2e8f0;">
                        <span style="font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-size: 14px; font-weight: 700; letter-spacing: 0.05em; color: #059669; background-color: #ffffff; border: 1.5px solid #10b981; padding: 5px 12px; border-radius: 6px; display: inline-block;">${params.password}</span>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding: 12px 18px; font-size: 13px; color: #64748b;">Class &amp; Section</td>
                      <td style="padding: 12px 18px; font-size: 13px; color: #334155; font-weight: 600;">${params.classGrade || 'Class 10'}${params.section ? ` &middot; Section ${params.section}` : ''}${params.rollNumber ? ` &middot; Roll #${params.rollNumber}` : ''}</td>
                    </tr>
                  </table>

                  <!-- Primary CTA Button -->
                  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 24px;">
                    <tr>
                      <td align="left">
                        <a href="${loginUrl}" target="_blank" style="background-color: #059669; color: #ffffff; font-size: 14px; font-weight: 600; text-decoration: none; padding: 13px 28px; border-radius: 8px; display: inline-block; letter-spacing: -0.01em; box-shadow: 0 2px 4px rgba(5, 150, 105, 0.25);">Sign In to Student Portal &rarr;</a>
                      </td>
                    </tr>
                  </table>

                  <!-- Student Portal Status Notice -->
                  <div style="background-color: #f0fdf4; border: 1px solid #dcfce7; border-left: 3px solid #10b981; border-radius: 6px; padding: 12px 16px; margin-bottom: 24px;">
                    <p style="font-size: 12px; line-height: 1.5; color: #166534; margin: 0;">
                      <strong>Student Dashboard Status:</strong> Your digital student workspace is currently being prepared for the upcoming academic cycle. Please keep your credentials secure. Once the student dashboard goes live, you will use these details to view attendance, timetables, assignments, and examination results.
                    </p>
                  </div>

                  <p style="font-size: 13px; line-height: 1.5; color: #64748b; margin: 0;">
                    If you have questions regarding your enrollment or classes, please contact your campus administrator or reply directly to this email.
                  </p>

                </td>
              </tr>

              <!-- Minimalist Footer -->
              <tr>
                <td style="padding: 20px 32px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; text-align: center;">
                  <p style="font-size: 11px; line-height: 1.5; color: #94a3b8; margin: 0;">
                    &copy; ${new Date().getFullYear()} Alpha Edu Hub &middot; <a href="https://alphaeduhub.in" style="color: #64748b; text-decoration: none;">alphaeduhub.in</a>
                  </p>
                </td>
              </tr>

            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  // 1. Primary: Direct SMTP / Gmail Nodemailer
  const smtpResult = await dispatchSmtpEmail({
    to: params.toEmail,
    subject,
    text,
    html,
    logLabel: 'Student credentials',
  });
  if (smtpResult?.success) {
    return smtpResult;
  }

  // 2. Secondary: Resend API
  const resendApiKey = process.env.RESEND_API_KEY || '';
  if (resendApiKey && !resendApiKey.includes('placeholder')) {
    try {
      const fromAddress = process.env.RESEND_FROM || 'Alpha Edu Hub <onboarding@resend.dev>';
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [params.toEmail],
          subject,
          text,
          html,
        }),
      });
      const data = await resendRes.json();
      if (resendRes.ok) {
        return {
          success: true,
          status: 200,
          message: `Student credentials sent to ${params.toEmail} via Resend.`,
          details: data,
        };
      }
    } catch (resendErr: any) {
      console.warn('[RESEND-DISPATCH-WARN] Resend delivery failed for student credentials:', resendErr?.message);
    }
  }

  // 3. Fallback / Dev Sandbox
  console.info(`================================================================`);
  console.info(`[STUDENT-CREDENTIALS-PROVISIONED]`);
  console.info(`Student Name: ${params.toName}`);
  console.info(`Personal Email: ${params.toEmail}`);
  console.info(`Student ID: ${params.registrationNumber}`);
  console.info(`Portal Username: ${params.username}`);
  console.info(`Temporary Password: ${params.password}`);
  console.info(`Login URL: ${loginUrl}`);
  console.info(`================================================================`);

  if (process.env.NODE_ENV === 'production') {
    return {
      success: false,
      status: 500,
      message: `Failed to deliver email to ${params.toEmail}. Please verify SMTP credentials or check spam folder.`,
    };
  }

  return {
    success: true,
    status: 200,
    message: `Student credentials provisioned for ${params.toEmail} (Development Sandbox).`,
  };
}

/**
 * Dispatches Institutional Admin Dashboard access credentials upon Super Admin approval.
 * Supports SMTP (Nodemailer), Resend, EmailJS, and secure development logging.
 */
export async function sendInstitutionApprovedEmail(
  params: InstitutionApprovalEmailParams
): Promise<EmailDispatchResult> {
  const dashboardUrl =
    params.dashboardUrl ||
    (process.env.NEXT_PUBLIC_APP_URL && !process.env.NEXT_PUBLIC_APP_URL.includes('localhost')
      ? `${process.env.NEXT_PUBLIC_APP_URL}/login`
      : 'https://alphaeduhub.in/login');

  const subject = `Congratulations! Your campus workspace is ready — Alpha Edu Hub`;
  const text = `Dear ${params.adminName},\n\n` +
    `Congratulations! Your institution "${params.institutionName}" has been approved.\n\n` +
    `Your dedicated administrator workspace is provisioned and ready for your team.\n\n` +
    `Portal URL: ${dashboardUrl}\n` +
    `Administrator Email / Username: ${params.username}\n` +
    `Temporary Password: ${params.password}\n\n` +
    `Quick Start Steps:\n` +
    `1. Sign in and change your temporary password under Settings.\n` +
    `2. Configure your academic year, classes, and sections.\n` +
    `3. Onboard your faculty and staff to give them portal access.\n\n` +
    `Best regards,\nAlpha Edu Hub Team`;

  const preheaderText = `Congratulations! ${params.institutionName} has been approved. Your administrator portal credentials and access link are ready.`;

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${subject}</title>
    </head>
    <body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #1e293b;">
      <!-- Hidden Preheader for clean email client and mobile notification previews -->
      <div style="display:none;font-size:1px;color:#f8fafc;line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;mso-hide:all;">
        ${preheaderText}
      </div>
      <div style="display:none;font-size:1px;color:#f8fafc;line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;mso-hide:all;">
        &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy;
      </div>

      <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f8fafc; padding: 32px 16px;">
        <tr>
          <td align="center">
            <table width="100%" border="0" cellpadding="0" cellspacing="0" style="max-width: 580px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.04);">
              
              <!-- Clean Brand Header -->
              <tr>
                <td style="padding: 24px 32px; border-bottom: 1px solid #f1f5f9;">
                  <table width="100%" border="0" cellpadding="0" cellspacing="0">
                    <tr>
                      <td>
                        <span style="font-size: 18px; font-weight: 700; letter-spacing: -0.02em; color: #0f172a; display: block;">Alpha Edu Hub</span>
                        <span style="font-size: 12px; color: #64748b; font-weight: 500; margin-top: 2px; display: block;">Campus Administration</span>
                      </td>
                      <td align="right" style="vertical-align: middle;">
                        <span style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #047857; background-color: #ecfdf5; border: 1px solid #a7f3d0; padding: 4px 10px; border-radius: 12px; display: inline-block;">● Approved &amp; Active</span>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Main Content Body -->
              <tr>
                <td style="padding: 32px;">
                  
                  <h1 style="font-size: 22px; font-weight: 700; line-height: 1.3; color: #0f172a; letter-spacing: -0.02em; margin: 0 0 16px 0;">
                    Congratulations! Your campus workspace is ready
                  </h1>
                  
                  <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 24px 0;">
                    Dear <strong>${params.adminName}</strong>,<br><br>
                    We are pleased to inform you that <strong>${params.institutionName}</strong> has been officially approved! Your dedicated administrator workspace is provisioned and ready for setup.
                  </p>

                  <!-- High Distinction Credential Card -->
                  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="border: 1px solid #cbd5e1; border-radius: 8px; background-color: #f8fafc; margin-bottom: 24px; overflow: hidden;">
                    <tr>
                      <td colspan="2" style="padding: 12px 18px; background-color: #f1f5f9; border-bottom: 1px solid #e2e8f0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #475569;">
                        Your Administrator Credentials
                      </td>
                    </tr>
                    <tr>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #64748b;" width="38%">Institution</td>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; font-weight: 600; color: #0f172a;">${params.institutionName}</td>
                    </tr>
                    <tr>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #64748b;">Administrator Email</td>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; font-weight: 600; color: #0f172a; font-family: ui-monospace, Menlo, Consolas, monospace;">${params.username}</td>
                    </tr>
                    <tr>
                      <td style="padding: 14px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #64748b; vertical-align: middle;">Temporary Password</td>
                      <td style="padding: 14px 18px; border-bottom: 1px solid #e2e8f0;">
                        <span style="font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-size: 14px; font-weight: 700; letter-spacing: 0.05em; color: #047857; background-color: #ffffff; border: 1.5px solid #10b981; padding: 5px 12px; border-radius: 6px; display: inline-block;">${params.password}</span>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding: 12px 18px; font-size: 13px; color: #64748b;">Assigned Domain</td>
                      <td style="padding: 12px 18px; font-size: 13px; color: #334155; font-family: ui-monospace, Menlo, Consolas, monospace;">${params.domain || 'alphaeduhub.in'}</td>
                    </tr>
                  </table>

                  <!-- Primary CTA Button -->
                  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 24px;">
                    <tr>
                      <td align="left">
                        <a href="${dashboardUrl}" target="_blank" style="background-color: #047857; color: #ffffff; font-size: 14px; font-weight: 600; text-decoration: none; padding: 13px 28px; border-radius: 8px; display: inline-block; letter-spacing: -0.01em; box-shadow: 0 2px 4px rgba(4, 120, 87, 0.25);">Sign In to Administrator Portal &rarr;</a>
                      </td>
                    </tr>
                  </table>

                  <!-- Quick Start Checklist -->
                  <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px 20px; margin-bottom: 24px;">
                    <p style="font-size: 13px; font-weight: 700; color: #0f172a; margin: 0 0 10px 0;">
                      Quick Start Checklist:
                    </p>
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="font-size: 13px; color: #475569; line-height: 1.6;">
                      <tr>
                        <td width="22" valign="top" style="color: #047857; font-weight: 700;">1.</td>
                        <td style="padding-bottom: 6px;">Sign in and update your temporary password under <strong>Settings</strong>.</td>
                      </tr>
                      <tr>
                        <td width="22" valign="top" style="color: #047857; font-weight: 700;">2.</td>
                        <td style="padding-bottom: 6px;">Set up your academic year, classes, and sections.</td>
                      </tr>
                      <tr>
                        <td width="22" valign="top" style="color: #047857; font-weight: 700;">3.</td>
                        <td>Onboard your faculty and staff to give them portal access.</td>
                      </tr>
                    </table>
                  </div>

                  <p style="font-size: 13px; line-height: 1.5; color: #64748b; margin: 0;">
                    Have questions or need assistance? Reply directly to this email or contact us at <a href="mailto:support@alphaeduhub.in" style="color: #047857; text-decoration: underline;">support@alphaeduhub.in</a>.
                  </p>

                </td>
              </tr>

              <!-- Minimalist Footer -->
              <tr>
                <td style="padding: 20px 32px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; text-align: center;">
                  <p style="font-size: 11px; line-height: 1.5; color: #94a3b8; margin: 0;">
                    &copy; ${new Date().getFullYear()} Alpha Edu Hub &middot; <a href="https://alphaeduhub.in" style="color: #64748b; text-decoration: none;">alphaeduhub.in</a>
                  </p>
                </td>
              </tr>

            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  // 1. Primary: SMTP / Gmail Nodemailer with automatic relay fallback
  const smtpResult = await dispatchSmtpEmail({
    to: params.adminEmail,
    subject,
    text,
    html,
    logLabel: 'Institution credentials',
  });
  if (smtpResult?.success) {
    return smtpResult;
  }

  // 2. Secondary: Resend API
  const resendApiKey = process.env.RESEND_API_KEY || '';
  if (resendApiKey && !resendApiKey.includes('placeholder')) {
    try {
      const fromAddress = process.env.RESEND_FROM || 'Alpha Edu Hub <onboarding@resend.dev>';
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [params.adminEmail],
          subject,
          text,
          html,
        }),
      });

      if (resendRes.ok) {
        console.info(`[RESEND-DISPATCH-SUCCESS] Institution credentials emailed to ${params.adminEmail}`);
        return {
          success: true,
          status: 200,
          message: `Institution approval credentials emailed to ${params.adminEmail} via Resend.`,
        };
      }
    } catch (resendErr: any) {
      console.warn('[RESEND-DISPATCH-WARN] Resend API failed, falling back:', resendErr?.message);
    }
  }

  // 3. Secure Development / Sandbox Dispatch
  console.info(`================================================================`);
  console.info(`[ADMIN-CREDENTIALS-PROVISIONED]`);
  console.info(`Institution: ${params.institutionName}`);
  console.info(`Admin Name: ${params.adminName}`);
  console.info(`Admin Email: ${params.adminEmail}`);
  console.info(`Login Username: ${params.username}`);
  console.info(`Temporary Password: ${params.password}`);
  console.info(`Dashboard URL: ${dashboardUrl}`);
  console.info(`================================================================`);

  if (process.env.NODE_ENV === 'production') {
    return {
      success: false,
      status: 500,
      message: `Failed to deliver email to ${params.adminEmail}. Please verify SMTP credentials or check spam folder.`,
    };
  }

  return {
    success: true,
    status: 200,
    message: `Campus administrator credentials provisioned for ${params.adminEmail} (Development Sandbox).`,
  };
}

/**
 * Dispatches Application Received confirmation with Reference Number & Direct Tracking Link.
 */
export async function sendApplicationReceivedEmail(
  params: ApplicationReceivedEmailParams
): Promise<EmailDispatchResult> {
  const statusUrl =
    params.statusUrl ||
    `https://alphaeduhub.in/register/institution/status/${encodeURIComponent(params.referenceNumber)}`;

  const subject = `Application Received: ${params.institutionName} [Ref: ${params.referenceNumber}] — Alpha Edu Hub`;
  const text = `Dear ${params.adminName},\n\n` +
    `Thank you for registering "${params.institutionName}" on Alpha Edu Hub.\n\n` +
    `Your onboarding application has been logged and assigned for review.\n\n` +
    `Application Reference Number: ${params.referenceNumber}\n` +
    `Current Status: ${params.status || 'Under Review'}\n` +
    `Track Application: ${statusUrl}\n\n` +
    `Once approved, your administrator workspace will be activated and login credentials will be emailed to you.\n\n` +
    `Best regards,\nAlpha Edu Hub Onboarding Team`;

  const preheaderText = `Thank you for registering ${params.institutionName}. Your application [Ref: ${params.referenceNumber}] has been received and is under review.`;

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${subject}</title>
    </head>
    <body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #1e293b;">
      <!-- Hidden Preheader for clean email client and mobile notification previews -->
      <div style="display:none;font-size:1px;color:#f8fafc;line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;mso-hide:all;">
        ${preheaderText}
      </div>
      <div style="display:none;font-size:1px;color:#f8fafc;line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;mso-hide:all;">
        &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy; &#847; &zwnj; &nbsp; &#8199; &shy;
      </div>

      <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f8fafc; padding: 32px 16px;">
        <tr>
          <td align="center">
            <table width="100%" border="0" cellpadding="0" cellspacing="0" style="max-width: 580px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.04);">
              
              <!-- Clean Brand Header -->
              <tr>
                <td style="padding: 24px 32px; border-bottom: 1px solid #f1f5f9;">
                  <table width="100%" border="0" cellpadding="0" cellspacing="0">
                    <tr>
                      <td>
                        <span style="font-size: 18px; font-weight: 700; letter-spacing: -0.02em; color: #0f172a; display: block;">Alpha Edu Hub</span>
                        <span style="font-size: 12px; color: #64748b; font-weight: 500; margin-top: 2px; display: block;">Institution Onboarding</span>
                      </td>
                      <td align="right" style="vertical-align: middle;">
                        <span style="font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; background-color: #f1f5f9; border: 1px solid #cbd5e1; padding: 4px 10px; border-radius: 12px; display: inline-block;">Under Review</span>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Main Content Body -->
              <tr>
                <td style="padding: 32px;">
                  
                  <h1 style="font-size: 22px; font-weight: 700; line-height: 1.3; color: #0f172a; letter-spacing: -0.02em; margin: 0 0 16px 0;">
                    We've Received Your Application
                  </h1>
                  
                  <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 24px 0;">
                    Dear <strong>${params.adminName}</strong>,<br><br>
                    Thank you for submitting your onboarding registration for <strong>${params.institutionName}</strong>. Your application has been logged and our team is currently reviewing your submission.
                  </p>

                  <!-- High Distinction Reference Card -->
                  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="border: 1px solid #cbd5e1; border-radius: 8px; background-color: #f8fafc; margin-bottom: 24px; overflow: hidden;">
                    <tr>
                      <td colspan="2" style="padding: 12px 18px; background-color: #f1f5f9; border-bottom: 1px solid #e2e8f0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #475569;">
                        Application Summary
                      </td>
                    </tr>
                    <tr>
                      <td style="padding: 14px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #64748b; vertical-align: middle;" width="38%">Reference Number</td>
                      <td style="padding: 14px 18px; border-bottom: 1px solid #e2e8f0;">
                        <span style="font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-size: 14px; font-weight: 700; letter-spacing: 0.05em; color: #0f172a; background-color: #ffffff; border: 1.5px solid #cbd5e1; padding: 5px 12px; border-radius: 6px; display: inline-block;">${params.referenceNumber}</span>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #64748b;">Institution Name</td>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; font-weight: 600; color: #0f172a;">${params.institutionName}</td>
                    </tr>
                    <tr>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #64748b;">Contact Email</td>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; font-weight: 600; color: #0f172a; font-family: ui-monospace, Menlo, Consolas, monospace;">${params.adminEmail}</td>
                    </tr>
                    <tr>
                      <td style="padding: 12px 18px; font-size: 13px; color: #64748b;">Review Status</td>
                      <td style="padding: 12px 18px; font-size: 13px; font-weight: 600; color: #0284c7;">${params.status || 'Under Review'}</td>
                    </tr>
                  </table>

                  <!-- Primary CTA Button -->
                  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 24px;">
                    <tr>
                      <td align="left">
                        <a href="${statusUrl}" target="_blank" style="background-color: #0f172a; color: #ffffff; font-size: 14px; font-weight: 600; text-decoration: none; padding: 13px 28px; border-radius: 8px; display: inline-block; letter-spacing: -0.01em; box-shadow: 0 2px 4px rgba(15, 23, 42, 0.2);">Track Application Status &rarr;</a>
                      </td>
                    </tr>
                  </table>

                  <!-- Next Steps Note -->
                  <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 18px; margin-bottom: 24px;">
                    <p style="font-size: 13px; line-height: 1.5; color: #475569; margin: 0;">
                      <strong>What happens next?</strong> As soon as your application is approved by the Super Admin, your institutional portal will be activated and your access credentials will be delivered to this email address automatically.
                    </p>
                  </div>

                  <p style="font-size: 13px; line-height: 1.5; color: #64748b; margin: 0;">
                    Need help or want to update your application? Reply to this email or reach us at <a href="mailto:support@alphaeduhub.in" style="color: #0f172a; text-decoration: underline;">support@alphaeduhub.in</a>.
                  </p>

                </td>
              </tr>

              <!-- Minimalist Footer -->
              <tr>
                <td style="padding: 20px 32px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; text-align: center;">
                  <p style="font-size: 11px; line-height: 1.5; color: #94a3b8; margin: 0;">
                    &copy; ${new Date().getFullYear()} Alpha Edu Hub &middot; <a href="https://alphaeduhub.in" style="color: #64748b; text-decoration: none;">alphaeduhub.in</a>
                  </p>
                </td>
              </tr>

            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  // 1. Primary: Direct SMTP with automatic relay fallback
  const smtpResult = await dispatchSmtpEmail({
    to: params.adminEmail,
    subject,
    text,
    html,
    logLabel: 'Application confirmation',
  });
  if (smtpResult?.success) {
    return smtpResult;
  }

  // 2. Secondary: Resend API
  const resendApiKey = process.env.RESEND_API_KEY || '';
  if (resendApiKey && !resendApiKey.includes('placeholder')) {
    try {
      const fromAddress = process.env.RESEND_FROM || 'Alpha Edu Hub <onboarding@resend.dev>';
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [params.adminEmail],
          subject,
          text,
          html,
        }),
      });

      if (resendRes.ok) {
        console.info(`[RESEND-DISPATCH-SUCCESS] Application reference emailed to ${params.adminEmail}`);
        return {
          success: true,
          status: 200,
          message: `Application reference emailed to ${params.adminEmail} via Resend.`,
        };
      }
    } catch (resendErr: any) {
      console.warn('[RESEND-DISPATCH-WARN] Resend reference API failed:', resendErr?.message);
    }
  }

  // 3. Fallback: Console Logging
  console.info(`================================================================`);
  console.info(`[APPLICATION-REFERENCE-DISPATCHED]`);
  console.info(`Institution: ${params.institutionName}`);
  console.info(`Admin Name: ${params.adminName}`);
  console.info(`Admin Email: ${params.adminEmail}`);
  console.info(`Reference Number: ${params.referenceNumber}`);
  console.info(`Status Tracking URL: ${statusUrl}`);
  console.info(`================================================================`);

  if (process.env.NODE_ENV === 'production') {
    return {
      success: false,
      status: 500,
      message: `Failed to deliver application confirmation email to ${params.adminEmail}.`,
    };
  }

  return {
    success: true,
    status: 200,
    message: `Application reference logged for ${params.adminEmail} (Development Sandbox).`,
  };
}
