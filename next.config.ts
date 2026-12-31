import type { NextConfig } from 'next';
import { APP_PATHS } from './src/shared/paths';
import { securityHeaders } from './src/shared/security-headers';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Every screen is the same static page. The client router picks the screen, which is
  // what lets the service worker open any of them offline from one cached file.
  async rewrites() {
    return APP_PATHS.filter((path) => path !== '/').map((source) => ({ source, destination: '/' }));
  },
  async headers() {
    return [
      { source: '/(.*)', headers: securityHeaders(process.env.NODE_ENV === 'development') },
      {
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
        ],
      },
    ];
  },
};

export default nextConfig;
