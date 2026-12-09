export function isGoogleOAuthEnabled(): boolean {
  return process.env.ENABLE_GOOGLE_OAUTH === 'true';
}

export function isRazorpayCheckoutEnabled(): boolean {
  return process.env.ENABLE_RAZORPAY_CHECKOUT === 'true';
}
