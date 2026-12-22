import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // The Prisma client generator's `output` is outside node_modules
  // (src/generated/prisma), so Next's serverless file tracing doesn't pick
  // up its query-engine binary automatically - without this, functions
  // deployed to Vercel fail at runtime with "could not locate the Query
  // Engine" even though `prisma generate` ran successfully at build time.
  outputFileTracingIncludes: {
    "/**/*": ["./src/generated/prisma/**/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
