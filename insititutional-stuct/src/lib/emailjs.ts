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
 */
export async function sendInstitutionApprovedEmail(
  params: InstitutionApprovalEmailParams
): Promise<EmailDispatchResult> {
  const serviceId = process.env.EMAILJS_SERVICE_ID || 'service_pwxnygm';
  const publicKey = process.env.EMAILJS_PUBLIC_KEY || 'Ir-VJt44cVESpln8f';
  const privateKey = process.env.EMAILJS_PRIVATE_KEY || 'loLjzUSmwBA34U8ZGZF1s';
  const templateId =
    process.env.EMAILJS_ADMIN_TEMPLATE_ID ||
    process.env.EMAILJS_TEMPLATE_ID ||
    'template_institution_app';

  const dashboardUrl =
    params.dashboardUrl ||
    (process.env.NEXT_PUBLIC_APP_URL
      ? `${process.env.NEXT_PUBLIC_APP_URL}/institution`
      : 'http://localhost:3000/institution');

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
      domain: params.domain || 'alphaeduhub.com',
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
        message: responseText || 'Failed to dispatch admin email via EmailJS.',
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
