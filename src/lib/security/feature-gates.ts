export interface GoogleOAuthConfigStatus {
  serverEnabled: boolean;
  clientEnabled: boolean;
  consistent: boolean;
  ready: boolean;
  hasSupabaseConfig: boolean;
}

export function isGoogleOAuthEnabled(): boolean {
  return process.env.ENABLE_GOOGLE_OAUTH === 'true';
}

export function getGoogleOAuthConfiguration(): GoogleOAuthConfigStatus {
  const serverEnabled = process.env.ENABLE_GOOGLE_OAUTH === 'true';
  const clientEnabled = process.env.NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH === 'true';
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    '';
  const hasSupabaseConfig = Boolean(
    supabaseUrl &&
      supabaseKey &&
      supabaseUrl.startsWith('https://') &&
      !supabaseKey.includes('placeholder')
  );
  return {
    serverEnabled,
    clientEnabled,
    consistent: serverEnabled === clientEnabled,
    ready: serverEnabled && clientEnabled && hasSupabaseConfig,
    hasSupabaseConfig,
  };
}

export function isTurnstileConfigured(): boolean {
  return Boolean(
    process.env.TURNSTILE_SECRET_KEY?.trim() &&
      process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()
  );
}

export function isRazorpayCheckoutEnabled(): boolean {
  return process.env.ENABLE_RAZORPAY_CHECKOUT === 'true';
}
