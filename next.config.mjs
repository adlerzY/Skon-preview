
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let withBundleAnalyzer = (config) => config;

if (process.env.ANALYZE === 'true') {
  try {
    const bundleAnalyzer = require('@next/bundle-analyzer').default;
    withBundleAnalyzer = bundleAnalyzer({ enabled: true });
  } catch {
  }
}

const noIndexHeaders = [
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
];

const isStaging = process.env.APP_ENV === 'staging' || process.env.VERCEL === '1';

const stagingCacheHeaders = [
  { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
  { key: 'CDN-Cache-Control', value: 'no-store' },
  { key: 'Cloudflare-CDN-Cache-Control', value: 'no-store' },
  { key: 'Vercel-CDN-Cache-Control', value: 'no-store' },
];
const nextConfig = {
  poweredByHeader: false,
  compress: true,
  serverExternalPackages: ['isomorphic-dompurify', 'jsdom'],

  images: {
    formats: ['image/webp'],

    deviceSizes: [640, 828, 1080, 1200, 1600],

    imageSizes: [16, 24, 32, 48, 64, 86, 96, 108, 128, 256, 384],

    qualities: [60, 65, 70, 75, 80, 82, 85, 86, 90, 95, 100],

    minimumCacheTTL: 60 * 60 * 24 * 30,

    dangerouslyAllowLocalIP: !isStaging,

    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'api.arena2battle.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'arena2battle.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'www.arena2battle.com',
        pathname: '/**',
      },
    ],
  },

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          ...(isStaging ? [...noIndexHeaders, ...stagingCacheHeaders] : []),
          { key: 'Strict-Transport-Security', value: 'max-age=15552000' },
          { key: 'Content-Security-Policy', value: "base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'" },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },

      { source: '/api/:path*', headers: noIndexHeaders },
      { source: '/admin/:path*', headers: noIndexHeaders },
      { source: '/admin-login', headers: noIndexHeaders },
      { source: '/my-account/:path*', headers: noIndexHeaders },
      { source: '/cart', headers: noIndexHeaders },

      ...(!isStaging ? [{
        source: '/:dir(images|avatars)/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=2592000, stale-while-revalidate=31536000',
          },
        ],
      }] : []),
    ];
  },

  experimental: {
    optimizePackageImports: ['lucide-react'],
    cpus: 2,
    staticGenerationMaxConcurrency: 2,
    staticGenerationMinPagesPerWorker: 8,
  },
};

export default withBundleAnalyzer(nextConfig);
