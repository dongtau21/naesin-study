import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Lets the app notice a newer deployment (see src/lib/update.ts).
  env: { NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" },
  cacheComponents: true,
  partialPrefetching: true,
  // Screens seen in the last 30s open instantly (tabs, back and forth). Every save calls router.refresh().
  experimental: { staleTimes: { dynamic: 30 } },
};

export default nextConfig;
