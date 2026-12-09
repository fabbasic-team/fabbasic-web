import type { NextConfig } from "next";

const canonicalDomain = (process.env.CANONICAL_DOMAIN || "fabbasic.com")
  .replace(/^https?:\/\//, "")
  .replace(/\/$/, "");

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "vdkyaxjtmhinmadsfzyp.supabase.co",
        pathname: "/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
        ],
      },
    ];
  },
  async redirects() {
    if (!canonicalDomain) return [];
    // Permanent 308 redirect from preview/staging *.vercel.app URLs to the single approved custom domain
    return [
      {
        source: "/:path*",
        has: [
          {
            type: "host",
            value: "(?<subdomain>.+)\\.vercel\\.app",
          },
        ],
        destination: `https://${canonicalDomain}/:path*`,
        statusCode: 308,
      },
    ];
  },
};

export default nextConfig;
