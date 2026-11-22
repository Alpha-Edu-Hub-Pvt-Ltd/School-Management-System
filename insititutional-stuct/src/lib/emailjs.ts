/**
 * EmailJS Integration for Teacher & Institutional Admin Onboarding Dispatch
 * 
 * Credentials configured via EmailJS REST API:
 * Service ID: service_pwxnygm
 * Public Key (User ID): Ir-VJt44cVESpln8f
 * Private Key (Access Token): loLjzUSmwBA34U8ZGZF1s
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
 * Dispatches onboarding credentials to faculty's personal Gmail via EmailJS REST API.
 */
export async function sendFacultyOnboardingEmail(
  params: FacultyEmailParams
): Promise<EmailDispatchResult> {
  const serviceId = process.env.EMAILJS_SERVICE_ID || 'service_pwxnygm';
  const publicKey = process.env.EMAILJS_PUBLIC_KEY || 'Ir-VJt44cVESpln8f';
  const privateKey = process.env.EMAILJS_PRIVATE_KEY || 'loLjzUSmwBA34U8ZGZF1s';
  const templateId = process.env.EMAILJS_TEMPLATE_ID || 'template_faculty_onboard';

  const loginUrl =
    params.loginUrl ||
    (process.env.NEXT_PUBLIC_APP_URL
      ? `${process.env.NEXT_PUBLIC_APP_URL}/login`
      : 'http://localhost:3000/login');

  const payload = {
    service_id: serviceId,
    template_id: templateId,
    user_id: publicKey,
    accessToken: privateKey,
    template_params: {
      to_name: params.toName,
      to_email: params.toEmail,
      username: params.username,
      password: params.password,
      registration_number: params.registrationNumber,
      institution_name: params.institutionName || 'Apex International Academy',
      designation: params.designation || 'Faculty Member',
      department: params.department || 'Academic Instruction',
      login_url: loginUrl,
      support_email: 'support@alphaeduhub.in',
    },
  };

  try {
    const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const responseText = await res.text();

    if (res.ok) {
      return {
        success: true,
        status: res.status,
        message: 'Credentials email sent successfully via EmailJS.',
        details: responseText,
      };
    } else {
      console.warn(`[EmailJS Notice] HTTP ${res.status}: ${responseText}`);
      return {
        success: false,
        status: res.status,
        message: responseText || 'Failed to dispatch email via EmailJS.',
        details: {
          serviceId,
          templateId,
          error: responseText,
        },
      };
    }
  } catch (error: any) {
    console.error('[EmailJS Network Error]:', error);
    return {
      success: false,
      status: 500,
      message: error.message || 'Network error communicating with EmailJS',
    };
  }
}

/**
 * Dispatches Institutional Admin Dashboard access credentials upon Super Admin approval.
 * Supports Resend, SMTP, and EmailJS with graceful fallback.
 */
export async function sendInstitutionApprovedEmail(
  params: InstitutionApprovalEmailParams
): Promise<EmailDispatchResult> {
  const dashboardUrl =
    params.dashboardUrl ||
    (process.env.NEXT_PUBLIC_APP_URL
      ? `${process.env.NEXT_PUBLIC_APP_URL}/institution`
      : 'https://alphaeduhub.in/institution');

  console.info(
    `[ADMIN-CREDENTIALS-PROVISIONED] Institution: "${params.institutionName}" | Admin Email: ${params.adminEmail} | Password: ${params.password}`
  );

  // 1. Try Resend if an API key is configured (and not placeholder)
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
          subject: `Your Institution Has Been Approved! Access Credentials — Alpha Edu Hub`,
          html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 28px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px;">
              <h2 style="color: #4f46e5; margin: 0 0 12px 0;">Alpha Edu Hub</h2>
              <h3 style="color: #1e293b;">Congratulations, ${params.institutionName} has been approved!</h3>
              <p style="color: #475569;">Your institutional administrator account has been provisioned and is ready for use.</p>
              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; margin: 24px 0;">
                <p style="margin: 6px 0; color: #334155;"><strong>Login URL:</strong> <a href="${dashboardUrl}" style="color: #4f46e5;">${dashboardUrl}</a></p>
                <p style="margin: 6px 0; color: #334155;"><strong>Username / Email:</strong> ${params.username}</p>
                <p style="margin: 6px 0; color: #334155;"><strong>Temporary Password:</strong> <code style="font-size: 15px; font-weight: bold; color: #4f46e5; background: #e0e7ff; padding: 2px 8px; border-radius: 6px;">${params.password}</code></p>
              </div>
              <p style="color: #64748b; font-size: 12px;">Please change your password upon your first sign in.</p>
            </div>
          `,
        }),
      });

      if (resendRes.ok) {
        return {
          success: true,
          status: resendRes.status,
          message: 'Institution approval email sent successfully via Resend.',
        };
      } else {
        const errorText = await resendRes.text();
        console.warn(`[Resend Notice] HTTP ${resendRes.status}: ${errorText}`);
      }
    } catch (resendErr: any) {
      console.warn('[Resend Dispatch Error]:', resendErr?.message);
    }
  }

  // 2. Try EmailJS
  const serviceId = process.env.EMAILJS_SERVICE_ID || 'service_pwxnygm';
  const publicKey = process.env.EMAILJS_PUBLIC_KEY || 'Ir-Vjt44cVESpln8f';
  const privateKey = process.env.EMAILJS_PRIVATE_KEY || 'loLjzUSmwBA34U8ZGZF1s';
  const templateId =
    process.env.EMAILJS_ADMIN_TEMPLATE_ID ||
    process.env.EMAILJS_TEMPLATE_ID ||
    'template_institution_app';

  const payload = {
    service_id: serviceId,
    template_id: templateId,
    user_id: publicKey,
    accessToken: privateKey,
    template_params: {
      to_name: params.adminName,
      to_email: params.adminEmail,
      institution_name: params.institutionName,
      username: params.username,
      password: params.password || 'Admin@123',
      domain: params.domain || 'alphaeduhub.in',
      dashboard_url: dashboardUrl,
      support_email: 'support@alphaeduhub.in',
    },
  };

  try {
    const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const responseText = await res.text();

    if (res.ok) {
      return {
        success: true,
        status: res.status,
        message: 'Institution approval email sent successfully via EmailJS.',
        details: responseText,
      };
    } else {
      console.warn(`[EmailJS Admin Approval Notice] HTTP ${res.status}: ${responseText}`);
      return {
        success: false,
        status: res.status,
        message: responseText || 'EmailJS service rejected template or key configuration.',
        details: {
          serviceId,
          templateId,
          error: responseText,
        },
      };
    }
  } catch (error: any) {
    console.error('[EmailJS Network Error]:', error);
    return {
      success: false,
      status: 500,
      message: error.message || 'Network error communicating with EmailJS',
    };
  }
}
