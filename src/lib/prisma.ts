import path from "node:path";
import fs from "node:fs";
import { PrismaClient } from "@/generated/prisma";

// Workaround for a Prisma + Turbopack bundling issue: with a custom client
// `output` path, Turbopack inlines the generated client's code into its own
// server chunk, which breaks the client's relative (import.meta.url based)
// lookup for the native query engine binary - the binary stays where it was
// generated, but the bundled code's notion of "where am I" no longer points
// there. Pinning the absolute path when that binary is actually present
// sidesteps the broken lookup; on Windows dev this path doesn't exist, so
// the default (working) resolution is left untouched.
const linuxEngine = path.join(process.cwd(), "src/generated/prisma/libquery_engine-rhel-openssl-3.0.x.so.node");
if (!process.env.PRISMA_QUERY_ENGINE_LIBRARY && fs.existsSync(linuxEngine)) {
  process.env.PRISMA_QUERY_ENGINE_LIBRARY = linuxEngine;
}

declare global {
  var __prisma: PrismaClient | undefined;
}

export const prisma = global.__prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  global.__prisma = prisma;
}
