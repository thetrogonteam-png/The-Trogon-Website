/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['sharp', 'pg', 'web-push', 'mammoth', 'jszip'],
  experimental: { serverActions: { bodySizeLimit: '25mb' } },
  // fonts and wordmark for the WhatsApp image
  outputFileTracingIncludes: { '/admin/posts/[id]/whatsapp-image': ['./assets/og/**'] },
  async redirects() {
    return [
      // www.thetrogon.com → thetrogon.com
      { source: '/:path*', has: [{ type: 'host', value: 'www.thetrogon.com' }], destination: 'https://thetrogon.com/:path*', permanent: true },
      { source: '/search', destination: '/', permanent: false }, { source: '/p/editorial-standards', destination: '/p/about', permanent: true }, { source: '/p/corrections', destination: '/p/about', permanent: true }, { source: '/games/flappy-trogon', destination: '/games/flapping-trogon', permanent: true },
    ];
  },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    }];
  },
};
export default nextConfig;
