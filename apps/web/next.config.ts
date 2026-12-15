import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Import only the icons that are used instead of the whole lucide-react barrel (smaller JS, faster first load).
  experimental: { optimizePackageImports: ['lucide-react', '@tanstack/react-query'] },
  // Dev server uses Turbopack (`next dev --turbopack`): pages compile far faster than with webpack.
  turbopack: {
    resolveAlias: { canvas: './src/lib/empty-module.ts' },
  },
  webpack: (config) => {
    // pdfjs-dist has an optional Node-only "canvas" dependency that must never be bundled.
    config.resolve.alias = { ...config.resolve.alias, canvas: false };
    return config;
  },
  // Production (Vercel): the browser calls /api on the web's own domain and Next proxies it to the API
  // deployment, so the httpOnly refresh cookie stays first-party. Set API_PROXY_TARGET to the API origin
  // and NEXT_PUBLIC_API_URL=/api. Locally neither is set and the web talks to http://localhost:4000/api.
  async rewrites() {
    const target = process.env.API_PROXY_TARGET?.replace(/\/$/, '');
    return target ? [{ source: '/api/:path*', destination: `${target}/api/:path*` }] : [];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;
