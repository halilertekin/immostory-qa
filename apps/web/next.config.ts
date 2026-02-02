import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Production output - standalone for container deployment
  ...(process.env.NODE_ENV === 'production' && {
    output: 'standalone',
  }),

  // TypeScript
  typescript: {
    ignoreBuildErrors: true,
  },

  // Optimize for production
  compress: true,
  poweredByHeader: false,
};

export default nextConfig;
