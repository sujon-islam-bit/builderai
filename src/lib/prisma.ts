import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * A single PrismaClient per server process.
 *
 * In development Next.js hot-reloads modules, which would create a new
 * connection pool on every edit. Stashing the client on `globalThis`
 * keeps one pool alive across reloads.
 */
/** Bump when the schema changes so a hot reload drops a client built from the old models. */
const PRISMA_REV = 4;

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; prismaRev?: number };

function createPrismaClient() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({ adapter });
}

if (globalForPrisma.prisma && globalForPrisma.prismaRev !== PRISMA_REV) {
  void globalForPrisma.prisma.$disconnect();
  globalForPrisma.prisma = undefined;
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaRev = PRISMA_REV;
}
