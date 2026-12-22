/** @type {import('next').NextConfig} */
const path = require('path');
const { withSentryConfig } = require('@sentry/nextjs/config');

// Compute allowed origins for Next.js 14 Server Actions
const rawAppDomain = (process.env.NEXT_PUBLIC_APP_DOMAIN || 'localhost:3000').trim();
const cleanAppDomain = rawAppDomain.replace(/^https?:\/\//, '').split('/')[0];
const baseDomain = cleanAppDomain.split(':')[0];

const defaultAllowedOrigins = [
  'localhost:3000',
  '127.0.0.1:3000',
  'alphaeduhub.in',
  '*.alphaeduhub.in',
  'schoolerp.in',
  '*.schoolerp.in',
  '*.vercel.app',
  cleanAppDomain,
];

// Add wildcard domain for multi-tenant subdomains (e.g. *.schoolerp.com)
if (baseDomain && baseDomain !== 'localhost' && baseDomain !== '127.0.0.1') {
  defaultAllowedOrigins.push(`*.${baseDomain}`);
}

// Add extra origins from environment (comma-separated list for custom domains or staging)
const extraAllowedOrigins = process.env.SERVER_ACTIONS_ALLOWED_ORIGINS
  ? process.env.SERVER_ACTIONS_ALLOWED_ORIGINS.split(',')
      .map((s) => s.trim().replace(/^https?:\/\//, '').split('/')[0])
      .filter(Boolean)
  : [];

const serverActionsAllowedOrigins = Array.from(
  new Set([...defaultAllowedOrigins, ...extraAllowedOrigins])
);

const nextConfig = {
  reactStrictMode: true,
  compress: true,
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  serverExternalPackages: [
    'bcryptjs',
    '@prisma/client',
    'ioredis',
    'bullmq',
    'razorpay',
    'pg',
  ],
  experimental: {
    serverActions: {
      allowedOrigins: serverActionsAllowedOrigins,
    },
    // Tree-shake icon libraries and animation packages so only used modules are bundled
    optimizePackageImports: ['lucide-react', 'framer-motion'],
  },
  poweredByHeader: false,
  async headers() {
    // Never cache static files or webpack chunks in development to prevent HMR chunk mismatch
    if (process.env.NODE_ENV !== 'production') {
      return [];
    }
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          {
            key: 'Content-Security-Policy',
            // 'unsafe-inline' remains for Next.js static prerender hydration scripts & Tailwind/Framer styles
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://challenges.cloudflare.com https://accounts.google.com https://va.vercel-scripts.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https: blob:; connect-src 'self' https://api.razorpay.com https://*.supabase.co https://api.groq.com https://accounts.google.com https://challenges.cloudflare.com https://va.vercel-scripts.com https://vitals.vercel-insights.com; frame-src 'self' https://api.razorpay.com https://challenges.cloudflare.com https://accounts.google.com; object-src 'none'; base-uri 'self'; form-action 'self';",
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-XSS-Protection', value: '0' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      {
        source: '/_next/static/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/images/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        source: '/landing/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        source: '/api/(institution|teacher|student|mobile|auth|storage|notifications|superadmin|ai)/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'private, no-store, max-age=0',
          },
        ],
      },
      {
        source: '/(.*).(svg|jpg|jpeg|png|webp|avif|ico|woff|woff2|ttf|eot)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ];
  },
};

module.exports = withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  silent: !process.env.CI || !process.env.SENTRY_AUTH_TOKEN,
  telemetry: false,
  sourcemaps: {
    disable: !process.env.SENTRY_AUTH_TOKEN,
  },
  webpack: {
    treeshake: {
      removeDebugLogging: true,
    },
  },
});
