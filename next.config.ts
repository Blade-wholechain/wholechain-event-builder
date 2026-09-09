import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output packs a minimal Node server for the desktop .app
  output: "standalone",
  outputFileTracingRoot: process.cwd(),
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
