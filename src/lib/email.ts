import nodemailer from 'nodemailer';

export interface SendOtpEmailParams {
  to: string;
  otp: string;
  tenantName?: string;
  recipientName?: string;
}

export interface SendSmsParams {
  phone: string;
  otp: string;
  tenantName?: string;
}

/**
 * Reusable Nodemailer transporter configured strictly from environment variables.
 * Returns null if GMAIL_USER/GMAIL_APP_PASSWORD (or SMTP equivalents) are absent.
 */
function createTransporter() {
  const user = (process.env.GMAIL_USER || process.env.SMTP_USER || '').trim();
  const pass = (process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASSWORD || '').replace(/\s+/g, '');

  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const localRelay = host && ['127.0.0.1', 'localhost', '::1'].includes(host);
  const auth = user && pass ? { user, pass } : undefined;
  if (!auth && (!localRelay || process.env.NODE_ENV === 'production')) return null;

  return nodemailer.createTransport({
    ...(host ? { host, port, secure: port === 465, requireTLS: !localRelay && port !== 465 } : { service: 'gmail' }),
    ...(auth ? { auth } : {}),
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });
}

/**
 * Core Resend Email Dispatcher with Automatic Domain Fallback & Error Handling.
 * Tries the primary configured sender (e.g. auth@alphaeduhub.in).
 * If the custom domain is pending DNS verification in Resend (status 403),
 * it seamlessly falls back to onboarding@resend.dev so OTP delivery NEVER fails.
 */
export async function sendEmailViaResend({
  to,
  subject,
  html,
  text,
  from,
}: {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
}): Promise<{ success: boolean; messageId?: string; error?: string; usedFallback?: boolean }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return { success: false, error: 'RESEND_API_KEY environment variable is not configured.' };
  }

  const primaryFrom =
    from ||
    process.env.RESEND_FROM ||
    process.env.EMAIL_FROM ||
    'Alpha Edu Hub <auth@alphaeduhub.in>';

  const recipients = Array.isArray(to) ? to : [to];

  try {
    // 1. Primary Attempt using configured domain
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: primaryFrom,
        to: recipients,
        subject,
        html,
        text,
      }),
    });

    if (response.ok) {
      const data = await response.json();
      return { success: true, messageId: data.id };
    }

    const errorPayload = await response.json().catch(() => ({}));
    const isDomainUnverified =
      response.status === 403 ||
      errorPayload?.message?.toLowerCase().includes('not verified') ||
      errorPayload?.name === 'validation_error';

    // 2. Automatic Fallback if custom domain is not yet verified in Resend
    if (isDomainUnverified) {
      console.warn(
        `[RESEND-DISPATCH-WARN] Primary sender (${primaryFrom}) domain is pending verification. Retrying via onboarding@resend.dev...`
      );

      const fallbackFrom = 'Alpha Edu Hub <onboarding@resend.dev>';
      const fallbackResponse = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fallbackFrom,
          to: recipients,
          subject,
          html,
          text,
        }),
      });

      if (fallbackResponse.ok) {
        const fallbackData = await fallbackResponse.json();
        return { success: true, messageId: fallbackData.id, usedFallback: true };
      }

      const fallbackError = await fallbackResponse.json().catch(() => ({}));
      return {
        success: false,
        error: fallbackError?.message || errorPayload?.message || 'Resend delivery failed.',
      };
    }

    return {
      success: false,
      error: errorPayload?.message || `Resend delivery failed with status ${response.status}`,
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Network error reaching Resend API';
    console.error('[RESEND-API-EXCEPTION]', errorMsg);
    return { success: false, error: errorMsg };
  }
}

async function dispatchEmailWithFallback({
  to,
  subject,
  html,
  text,
  tenantName = 'Alpha Edu Hub',
  fallbackError = 'Email could not be delivered.',
}: {
  to: string;
  subject: string;
  html: string;
  text: string;
  tenantName?: string;
  fallbackError?: string;
}): Promise<{ success: boolean; messageId?: string; error?: string }> {
  // 1. Primary: Resend API Dispatch
  if (process.env.RESEND_API_KEY) {
    const resendResult = await sendEmailViaResend({ to, subject, html, text });
    if (resendResult.success) {
      return resendResult;
    }
    console.warn('[EMAIL-DISPATCH-RESEND-FAILED]', resendResult.error, 'Falling back to SMTP/transporter...');
  }

  // 2. Secondary: SMTP Nodemailer
  const transporter = createTransporter();
  if (transporter) {
    const fromAddress = process.env.SMTP_FROM || process.env.EMAIL_FROM || `"${tenantName}" <no-reply@schoolerp.in>`;
    try {
      const info = await transporter.sendMail({ from: fromAddress, to, subject, text, html });
      return { success: true, messageId: info.messageId };
    } catch (smtpErr) {
      console.error('[EMAIL-DISPATCH-SMTP-FAILED]', smtpErr);
    }
  }

  return { success: false, error: fallbackError };
}

/**
 * Dispatches a clean, minimal admin login 2FA OTP email via Resend or SMTP.
 */
export async function sendAdminLoginOtpEmail({
  to,
  otp,
  tenantName = 'Alpha Edu Hub',
  recipientName = 'Administrator',
}: SendOtpEmailParams): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const subject = `${tenantName} — Admin Sign-In Verification Code`;
  const text = `Hello ${recipientName},\n\nYour 6-digit verification code to sign in to ${tenantName} is: ${otp}\n\nThis code expires in 5 minutes. If you did not attempt to sign in, reset your password immediately.`;
  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background-color: #ffffff; border: 1px solid #d1d5db; color: #111827;">
      <p style="margin: 0 0 12px 0; font-size: 16px; font-weight: 700;">${tenantName} — Admin Login Verification</p>
      <p style="margin: 0 0 14px 0; font-size: 14px; line-height: 1.5; color: #374151;">Hello ${recipientName},</p>
      <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.5; color: #374151;">Enter the 6-digit code below to complete your sign-in:</p>
      <div style="padding: 14px 18px; background-color: #f9fafb; border: 1px solid #d1d5db; text-align: center; margin: 0 0 16px 0;">
        <span style="font-family: 'Courier New', Courier, monospace; font-size: 28px; font-weight: 700; letter-spacing: 8px; color: #111827;">${otp}</span>
      </div>
      <p style="margin: 0 0 8px 0; font-size: 12px; color: #4b5563;">Valid for 5 minutes. Single-use only.</p>
      <p style="margin: 0; font-size: 12px; color: #6b7280;">If you did not attempt this sign-in, please change your password immediately.</p>
    </div>
  `;

  return dispatchEmailWithFallback({
    to,
    subject,
    html,
    text,
    tenantName,
    fallbackError: 'Admin verification email could not be delivered.',
  });
}

/**
 * Dispatches a password reset OTP verification email via Resend, SMTP, or secure dev log.
 */
export async function sendPasswordResetOtpEmail({
  to,
  otp,
  tenantName = 'Alpha Edu Hub',
  recipientName = 'User',
}: SendOtpEmailParams): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const subject = `${tenantName} — Password Reset Verification Code`;
  const text = `Hello ${recipientName},\n\nYour verification code to reset your ${tenantName} password is: ${otp}\n\nThis code is valid for 10 minutes. If you did not request this, please disregard or alert your school administrator.`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 28px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; box-shadow: 0 4px 12px rgba(0,0,0,0.03);">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #0b72e7; margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.02em;">${tenantName}</h2>
        <p style="color: #64748b; font-size: 12px; margin-top: 4px; font-weight: 500;">Multi-Tenant School Management Platform</p>
      </div>
      
      <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 22px; margin-bottom: 20px;">
        <h3 style="color: #0f172a; margin-top: 0; font-size: 17px; font-weight: 700;">Password Reset Verification</h3>
        <p style="color: #475569; font-size: 14px; line-height: 1.5; margin-bottom: 8px;">Hello <strong>${recipientName}</strong>,</p>
        <p style="color: #475569; font-size: 14px; line-height: 1.5;">We received a request to reset your password. Use the single-use One-Time Password (OTP) below to authenticate your identity:</p>
        
        <div style="background: linear-gradient(135deg, #0b72e7 0%, #0056b3 100%); padding: 18px 24px; text-align: center; border-radius: 10px; margin: 24px 0; box-shadow: 0 4px 14px rgba(11, 114, 231, 0.25);">
          <span style="font-family: 'SF Mono', Monaco, Consolas, 'Courier New', monospace; font-size: 34px; font-weight: 800; letter-spacing: 10px; color: #ffffff; display: block; margin-left: 10px;">${otp}</span>
        </div>
        
        <div style="background-color: #fef3c7; border: 1px solid #fde68a; border-radius: 8px; padding: 10px 14px; margin-top: 16px;">
          <p style="color: #92400e; font-size: 12px; line-height: 1.5; margin: 0; font-weight: 500;">
            ⏳ <strong>Expiry:</strong> This code expires in <strong>10 minutes</strong> and is single-use only.
          </p>
        </div>
      </div>
      
      <p style="color: #94a3b8; font-size: 12px; line-height: 1.5; text-align: center; margin: 16px 0 0 0;">
        If you did not initiate this request, your password remains unchanged. Please alert your institutional administrator immediately.
      </p>
      <hr style="border: 0; border-top: 1px solid #f1f5f9; margin: 20px 0 16px 0;" />
      <p style="color: #cbd5e1; font-size: 11px; text-align: center; margin: 0;">&copy; ${new Date().getFullYear()} ${tenantName} &middot; Powered by Resend Infrastructure</p>
    </div>
  `;

  return dispatchEmailWithFallback({
    to,
    subject,
    html,
    text,
    tenantName,
    fallbackError: 'Password reset email could not be delivered.',
  });
}

/**
 * Dispatches an institutional verification OTP email for Students, Teachers, and Admins (2FA or identity verification).
 */
export async function sendVerificationOtpEmail({
  to,
  otp,
  purpose = 'Identity Verification',
  tenantName = 'Alpha Edu Hub',
  recipientName = 'User',
}: SendOtpEmailParams & { purpose?: string }): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const subject = `${tenantName} — ${purpose} Code: ${otp}`;
  const text = `Hello ${recipientName},\n\nYour ${purpose} code for ${tenantName} is: ${otp}\n\nThis verification code expires in 10 minutes.`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 28px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; box-shadow: 0 4px 12px rgba(0,0,0,0.03);">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #0b72e7; margin: 0; font-size: 22px; font-weight: 800;">${tenantName}</h2>
        <p style="color: #64748b; font-size: 12px; margin-top: 4px;">Institutional Security Verification</p>
      </div>
      
      <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 22px; margin-bottom: 20px;">
        <h3 style="color: #0f172a; margin-top: 0; font-size: 17px; font-weight: 700;">${purpose}</h3>
        <p style="color: #475569; font-size: 14px; line-height: 1.5; margin-bottom: 8px;">Hello <strong>${recipientName}</strong>,</p>
        <p style="color: #475569; font-size: 14px; line-height: 1.5;">Please use the following 6-digit verification code to complete your ${purpose.toLowerCase()}:</p>
        
        <div style="background: linear-gradient(135deg, #0b72e7 0%, #0056b3 100%); padding: 18px 24px; text-align: center; border-radius: 10px; margin: 24px 0; box-shadow: 0 4px 14px rgba(11, 114, 231, 0.25);">
          <span style="font-family: 'SF Mono', Monaco, Consolas, 'Courier New', monospace; font-size: 34px; font-weight: 800; letter-spacing: 10px; color: #ffffff; display: block; margin-left: 10px;">${otp}</span>
        </div>
        
        <p style="color: #64748b; font-size: 12px; line-height: 1.5; margin: 0;">This code is valid for <strong>10 minutes</strong>. Do not share this code with anyone.</p>
      </div>
      
      <p style="color: #cbd5e1; font-size: 11px; text-align: center; margin: 0;">&copy; ${new Date().getFullYear()} ${tenantName} &middot; Protected by Resend</p>
    </div>
  `;

  if (process.env.RESEND_API_KEY) {
    const resendResult = await sendEmailViaResend({ to, subject, html, text });
    if (resendResult.success) {
      return resendResult;
    }
  }

  const transporter = createTransporter();
  if (transporter) {
    const fromAddress = process.env.SMTP_FROM || process.env.EMAIL_FROM || `"${tenantName}" <no-reply@schoolerp.in>`;
    const info = await transporter.sendMail({ from: fromAddress, to, subject, text, html });
    return { success: true, messageId: info.messageId };
  }

  return { success: false, error: 'Verification email could not be delivered.' };
}


/**
 * Dispatches an SMS OTP via MSG91 / Twilio or logged securely.
 */
export async function sendSmsOtp({
  phone,
  otp,
  tenantName = 'School ERP',
}: SendSmsParams): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    // 1. MSG91 Gateway Integration
    if (process.env.MSG91_AUTH_KEY && process.env.MSG91_TEMPLATE_ID) {
      const res = await fetch('https://control.msg91.com/api/v5/otp', {
        method: 'POST',
        headers: {
          'authkey': process.env.MSG91_AUTH_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          template_id: process.env.MSG91_TEMPLATE_ID,
          mobile: phone.startsWith('+') ? phone.slice(1) : phone,
          otp,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        return { success: true, messageId: data.request_id };
      }
    }

    // 2. Twilio Gateway Integration
    if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER) {
      const auth = Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
      const params = new URLSearchParams({
        To: phone.startsWith('+') ? phone : `+91${phone}`,
        From: process.env.TWILIO_PHONE_NUMBER,
        Body: `Your ${tenantName} verification code is ${otp}. Valid for 10 minutes.`,
      });

      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        }
      );

      if (res.ok) {
        const data = await res.json();
        return { success: true, messageId: data.sid };
      }
    }

    return { success: false, error: 'SMS delivery is unavailable.' };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Failed to send SMS OTP';
    console.error('[SMS-DISPATCH-ERROR]', errorMsg);
    return { success: false, error: errorMsg };
  }
}

/**
 * Generic email dispatcher reusing configured Resend API or SMTP Transporter with dev fallback
 */
async function sendBrandedEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    if (process.env.RESEND_API_KEY) {
      const resendResult = await sendEmailViaResend({ to, subject, html, text });
      if (resendResult.success) {
        return resendResult;
      }
    }

    const transporter = createTransporter();
    if (transporter) {
      const configuredUser = (process.env.GMAIL_USER || process.env.SMTP_USER || '').trim();
      const fromAddress = process.env.SMTP_FROM || process.env.EMAIL_FROM || (configuredUser ? `"Alpha Edu Hub" <${configuredUser}>` : 'Alpha Edu Hub <no-reply@alphaeduhub.in>');
      try {
        const info = await transporter.sendMail({
          from: fromAddress,
          to,
          replyTo: configuredUser || undefined,
          subject,
          text,
          html,
        });
        return { success: true, messageId: info.messageId };
      } catch (primaryErr: any) {
        console.error('[EMAIL-DISPATCH-ERROR] Primary SMTP failed:', primaryErr?.message);
      }
    }

    console.info(`[EMAIL-DISPATCH-DEV] To: ${to} | Subject: ${subject}`);
    if (process.env.NODE_ENV === 'production') {
      return { success: false, error: 'Email delivery failed. Please check SMTP configuration.' };
    }
    return { success: true, messageId: `dev-mail-${Date.now()}` };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Failed to dispatch email';
    console.error('[EMAIL-DISPATCH-ERROR]', errorMsg);
    return { success: false, error: errorMsg };
  }
}

export async function sendRegistrationReceivedEmail({
  to,
  recipientName,
  institutionName,
  applicationNumber,
}: {
  to: string;
  recipientName: string;
  institutionName: string;
  applicationNumber: string;
}) {
  const subject = `Application Received: ${institutionName} [Ref: ${applicationNumber}] — Alpha Edu Hub`;
  const text = `Dear ${recipientName},\n\nThank you for submitting your application to onboard ${institutionName} onto Alpha Edu Hub.\n\nYour application reference number is: ${applicationNumber}.\n\nOur platform team is currently reviewing your registration. Once approved, you will receive your administrator workspace credentials.\n\nBest regards,\nAlpha Edu Hub Onboarding Team`;
  const preheaderText = `Thank you for registering ${institutionName}. Your application [Ref: ${applicationNumber}] is under review.`;

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${subject}</title>
    </head>
    <body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #1e293b;">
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

              <tr>
                <td style="padding: 32px;">
                  <h1 style="font-size: 22px; font-weight: 700; line-height: 1.3; color: #0f172a; letter-spacing: -0.02em; margin: 0 0 16px 0;">
                    We've Received Your Application
                  </h1>
                  
                  <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 24px 0;">
                    Dear <strong>${recipientName}</strong>,<br><br>
                    Thank you for submitting your onboarding registration for <strong>${institutionName}</strong>. Your application has been logged and our team is currently reviewing your submission.
                  </p>

                  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="border: 1px solid #cbd5e1; border-radius: 8px; background-color: #f8fafc; margin-bottom: 24px; overflow: hidden;">
                    <tr>
                      <td colspan="2" style="padding: 12px 18px; background-color: #f1f5f9; border-bottom: 1px solid #e2e8f0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #475569;">
                        Application Summary
                      </td>
                    </tr>
                    <tr>
                      <td style="padding: 14px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #64748b; vertical-align: middle;" width="38%">Reference Number</td>
                      <td style="padding: 14px 18px; border-bottom: 1px solid #e2e8f0;">
                        <span style="font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-size: 14px; font-weight: 700; letter-spacing: 0.05em; color: #0f172a; background-color: #ffffff; border: 1.5px solid #cbd5e1; padding: 5px 12px; border-radius: 6px; display: inline-block;">${applicationNumber}</span>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #64748b;">Institution Name</td>
                      <td style="padding: 12px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; font-weight: 600; color: #0f172a;">${institutionName}</td>
                    </tr>
                    <tr>
                      <td style="padding: 12px 18px; font-size: 13px; color: #64748b;">Current Status</td>
                      <td style="padding: 12px 18px; font-size: 13px; font-weight: 600; color: #0284c7;">Under Review</td>
                    </tr>
                  </table>

                  <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 18px; margin-bottom: 24px;">
                    <p style="font-size: 13px; line-height: 1.5; color: #475569; margin: 0;">
                      <strong>What's next?</strong> Our platform team is verifying your application details. Once approved, you will receive an email with your administrator workspace login link and credentials.
                    </p>
                  </div>

                  <p style="font-size: 13px; line-height: 1.5; color: #64748b; margin: 0;">
                    Have questions? Reply directly to this email or write to <a href="mailto:support@alphaeduhub.in" style="color: #0f172a; text-decoration: underline;">support@alphaeduhub.in</a>.
                  </p>
                </td>
              </tr>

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

  return sendBrandedEmail({ to, subject, html, text });
}

export async function sendApplicationApprovedEmail({
  to,
  recipientName,
  institutionName,
  activationLink,
}: {
  to: string;
  recipientName: string;
  institutionName: string;
  activationLink: string;
}) {
  const subject = `Congratulations! Your campus workspace is ready — Alpha Edu Hub`;
  const text = `Dear ${recipientName},\n\nCongratulations! Your application for ${institutionName} has been approved.\n\nYour administrator workspace is ready. Activate your administrator account here:\n${activationLink}\n\nThis activation link is valid for 7 days.\n\nBest regards,\nAlpha Edu Hub Team`;
  const preheaderText = `Congratulations! ${institutionName} has been approved. Activate your administrator account inside.`;

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${subject}</title>
    </head>
    <body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #1e293b;">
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

              <tr>
                <td style="padding: 32px;">
                  <h1 style="font-size: 22px; font-weight: 700; line-height: 1.3; color: #0f172a; letter-spacing: -0.02em; margin: 0 0 16px 0;">
                    Congratulations! Your campus workspace is ready
                  </h1>
                  
                  <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 24px 0;">
                    Dear <strong>${recipientName}</strong>,<br><br>
                    Congratulations! Your application for <strong>${institutionName}</strong> has been reviewed and officially approved. Your administrator workspace is provisioned and ready for activation.
                  </p>

                  <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 24px;">
                    <tr>
                      <td align="left">
                        <a href="${activationLink}" target="_blank" style="background-color: #047857; color: #ffffff; font-size: 14px; font-weight: 600; text-decoration: none; padding: 13px 28px; border-radius: 8px; display: inline-block; letter-spacing: -0.01em; box-shadow: 0 2px 4px rgba(4, 120, 87, 0.25);">Activate Administrator Account &rarr;</a>
                      </td>
                    </tr>
                  </table>

                  <p style="font-size: 12px; line-height: 1.5; color: #64748b; margin: 0 0 20px 0; word-break: break-all;">
                    Or copy and paste this link into your browser:<br/>
                    <a href="${activationLink}" style="color: #047857;">${activationLink}</a>
                  </p>

                  <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-bottom: 24px;">
                    <p style="font-size: 12px; line-height: 1.5; color: #64748b; margin: 0;">
                      🔒 This activation link is securely signed and will expire in <strong>7 days</strong>.
                    </p>
                  </div>

                  <p style="font-size: 13px; line-height: 1.5; color: #64748b; margin: 0;">
                    Have questions? Reply directly to this email or reach us at <a href="mailto:support@alphaeduhub.in" style="color: #047857; text-decoration: underline;">support@alphaeduhub.in</a>.
                  </p>
                </td>
              </tr>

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

  return sendBrandedEmail({ to, subject, html, text });
}

export async function sendApplicationRejectedEmail({
  to,
  recipientName,
  institutionName,
  reason,
}: {
  to: string;
  recipientName: string;
  institutionName: string;
  reason?: string;
}) {
  const subject = `Update Regarding Your Application for ${institutionName} — Alpha Edu Hub`;
  const text = `Dear ${recipientName},\n\nThank you for your interest in Alpha Edu Hub. After review, we are unable to approve your application for ${institutionName} at this time.\n\nReason: ${reason || 'Details could not be verified'}\n\nIf you have questions, please contact support@alphaeduhub.in.`;
  const preheaderText = `Update regarding your onboarding application for ${institutionName}.`;

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${subject}</title>
    </head>
    <body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #1e293b;">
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
              
              <tr>
                <td style="padding: 24px 32px; border-bottom: 1px solid #f1f5f9;">
                  <table width="100%" border="0" cellpadding="0" cellspacing="0">
                    <tr>
                      <td>
                        <span style="font-size: 18px; font-weight: 700; letter-spacing: -0.02em; color: #0f172a; display: block;">Alpha Edu Hub</span>
                        <span style="font-size: 12px; color: #64748b; font-weight: 500; margin-top: 2px; display: block;">Institution Onboarding</span>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <tr>
                <td style="padding: 32px;">
                  <h1 style="font-size: 22px; font-weight: 700; line-height: 1.3; color: #0f172a; letter-spacing: -0.02em; margin: 0 0 16px 0;">
                    Application Status Update
                  </h1>
                  
                  <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 24px 0;">
                    Dear <strong>${recipientName}</strong>,<br><br>
                    Thank you for your interest in onboarding <strong>${institutionName}</strong> onto Alpha Edu Hub. After review, we are unable to approve your application at this time.
                  </p>

                  ${
                    reason
                      ? `<div style="background-color: #fef2f2; border: 1px solid #fecaca; border-left: 3px solid #ef4444; border-radius: 6px; padding: 12px 16px; margin-bottom: 24px;">
                          <strong style="color: #991b1b; font-size: 13px; display: block; margin-bottom: 4px;">Reason for decision:</strong>
                          <p style="color: #7f1d1d; font-size: 13px; margin: 0; line-height: 1.5;">${reason}</p>
                        </div>`
                      : ''
                  }

                  <p style="font-size: 13px; line-height: 1.6; color: #475569; margin: 0 0 16px 0;">
                    If you believe this decision was made in error or wish to submit updated documentation, please contact our onboarding support team at <a href="mailto:support@alphaeduhub.in" style="color: #0284c7; text-decoration: underline;">support@alphaeduhub.in</a>.
                  </p>
                </td>
              </tr>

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

  return sendBrandedEmail({ to, subject, html, text });
}

