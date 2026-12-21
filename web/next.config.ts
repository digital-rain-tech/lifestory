import type { NextConfig } from 'next'
const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  turbopack: { root: process.cwd() },
  outputFileTracingIncludes: {
    '/demo': ['./studio/demo.html'],
    '/api/album/guide': ['./guides/Workplace-farewell.pdf'],
    '/preview/*': ['./studio/*', './public/preview/blue.html'],
  },
  images: { localPatterns: [] },
  async redirects() {
    // The production forms and owner cookie are bound to one exact origin.
    const keeper = {
      source: '/preview/blue.html',
      has: [{ type: 'query' as const, key: 'organize' }],
      destination: '/preview/keeper.html',
      permanent: false,
    }
    return [keeper]
  },
  async headers() {
    // Runtime storage is configured after build. Local media stays on this host.
    const mediaHost = ' https://*.r2.cloudflarestorage.com'
    const hidden = [
      '/album/:path*',
      '/demo',
      '/access',
      '/preview/:path*',
      '/api/:path*',
      '/answer/:path*',
      '/signup/:path*',
      '/join/:path*',
    ].map((source) => ({
      source,
      headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }],
    }))
    return [
      ...hidden,
      {
        source: '/ah-ling/LifeStory.mp4',
        headers: [
          {
            key: 'Content-Disposition',
            value: 'attachment; filename="LifeStory-Seven-Minutes-Fast.mp4"',
          },
        ],
      },
      {
        source: '/ah-ling/:asset*',
        headers: [
          {
            key: 'Cache-Control',
            value:
              'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'no-referrer' },

          {
            key: 'Permissions-Policy',
            value: 'microphone=(self), camera=(), geolocation=()',
          },
          {
            key: 'Content-Security-Policy',
            value:
              "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; img-src 'self' blob: data:" +
              mediaHost +
              "; media-src 'self' blob:" +
              mediaHost,
          },
        ],
      },
    ]
  },
}
export default config
