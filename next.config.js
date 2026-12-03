/** @type {import('next').NextConfig} */
const path = require('path');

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
  swcMinify: true,
  compress: true,
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
  eslint: {
    ignoreDuringBuilds: false,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  experimental: {
    serverActions: {
      allowedOrigins: serverActionsAllowedOrigins,
    },
    serverComponentsExternalPackages: [
      'bcryptjs',
      '@prisma/client',
      'ioredis',
      'bullmq',
      'razorpay',
      'pg',
      'xlsx',
    ],
    // Tree-shake icon libraries and animation packages so only used modules are bundled
    optimizePackageImports: ['lucide-react', 'framer-motion'],
  },
  poweredByHeader: false,
  webpack: (config) => {
    config.resolve = config.resolve || {};
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      '@/context': path.resolve(__dirname, 'insititutional-stuct/src/context'),
      '@/components/institution': path.resolve(__dirname, 'insititutional-stuct/src/components/institution'),
      '@/components/teacher': path.resolve(__dirname, 'insititutional-stuct/src/components/teacher'),
      '@/components/views': path.resolve(__dirname, 'insititutional-stuct/src/components/views'),
      '@/components/ai': path.resolve(__dirname, 'insititutional-stuct/src/components/ai'),
      '@/components/Sidebar': path.resolve(__dirname, 'insititutional-stuct/src/components/Sidebar.tsx'),
      '@/components/TopNav': path.resolve(__dirname, 'insititutional-stuct/src/components/TopNav.tsx'),
      '@/components/StatCard': path.resolve(__dirname, 'insititutional-stuct/src/components/StatCard.tsx'),
      '@/components/PlatformGrowthChart': path.resolve(__dirname, 'insititutional-stuct/src/components/PlatformGrowthChart.tsx'),
      '@/components/RecentInstitutionsTable': path.resolve(__dirname, 'insititutional-stuct/src/components/RecentInstitutionsTable.tsx'),
      '@/components/QuickActionsCard': path.resolve(__dirname, 'insititutional-stuct/src/components/QuickActionsCard.tsx'),
      '@/components/RecentActivityCard': path.resolve(__dirname, 'insititutional-stuct/src/components/RecentActivityCard.tsx'),
      '@/components/AddInstitutionModal': path.resolve(__dirname, 'insititutional-stuct/src/components/AddInstitutionModal.tsx'),
      '@/components/SetCapacityModal': path.resolve(__dirname, 'insititutional-stuct/src/components/SetCapacityModal.tsx'),
      '@/components/DashboardSkeleton': path.resolve(__dirname, 'insititutional-stuct/src/components/DashboardSkeleton.tsx'),
      '@/components/FloatingAiAssistant': path.resolve(__dirname, 'insititutional-stuct/src/components/FloatingAiAssistant.tsx'),
      '@/components/InstitutionsView': path.resolve(__dirname, 'insititutional-stuct/src/components/InstitutionsView.tsx'),
      '@/components/AuditLogsModal': path.resolve(__dirname, 'insititutional-stuct/src/components/AuditLogsModal.tsx'),
      '@/components/ManagePlansModal': path.resolve(__dirname, 'insititutional-stuct/src/components/ManagePlansModal.tsx'),
      '@/components/ReviewApplicationsModal': path.resolve(__dirname, 'insititutional-stuct/src/components/ReviewApplicationsModal.tsx'),
      '@/components/SystemHealthModal': path.resolve(__dirname, 'insititutional-stuct/src/components/SystemHealthModal.tsx'),
      '@/lib/auth': path.resolve(__dirname, 'insititutional-stuct/src/lib/auth'),
      '@/lib/security': path.resolve(__dirname, 'insititutional-stuct/src/lib/security'),
      '@/lib/rate-limit': path.resolve(__dirname, 'src/lib/rate-limit.ts'),
      '@/lib/redis': path.resolve(__dirname, 'src/lib/redis.ts'),
      '@/lib/cache': path.resolve(__dirname, 'insititutional-stuct/src/lib/cache.ts'),
      '@/lib/timetableGenerator': path.resolve(__dirname, 'insititutional-stuct/src/lib/timetableGenerator.ts'),
      '@/lib/utils': path.resolve(__dirname, 'insititutional-stuct/src/lib/utils.ts'),
    };
    return config;
  },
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
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com https://*.clerk.accounts.dev https://challenges.cloudflare.com https://accounts.google.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https: blob:; connect-src 'self' https://api.razorpay.com https://*.clerk.accounts.dev https://*.supabase.co https://api.groq.com https://accounts.google.com; frame-src 'self' https://api.razorpay.com https://challenges.cloudflare.com https://accounts.google.com;",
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

module.exports = nextConfig;
