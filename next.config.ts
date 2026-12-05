import type { NextConfig } from "next";

// Internal, fully authenticated app: every page is per-user and dynamic,
// so Cache Components / Partial Prefetching are intentionally left off.
const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "postgres", "exceljs"],
  poweredByHeader: false,
  // Never ship local data, secrets or private business seed with a deployment bundle;
  // do ship SQL migrations (read at runtime when DB_AUTO_MIGRATE=true).
  outputFileTracingExcludes: { "/**": ["./.data/**/*", "./seed/private/**/*", "./.env*"] },
  outputFileTracingIncludes: { "/**": ["./drizzle/**/*"] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
