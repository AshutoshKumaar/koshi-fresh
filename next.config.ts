import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Keep optimized remote and local images reusable without making mutable
    // source assets immutable at the CDN layer.
    minimumCacheTTL: 3600,
    remotePatterns: [{ protocol: "https", hostname: "firebasestorage.googleapis.com", pathname: "/v0/b/**" }],
  },
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
