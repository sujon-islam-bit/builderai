/**
 * Seed a demo account with one agent per template.
 *
 * pnpm db:seed
 *
 * Sign in with demo@example.com / demo-password (override with SEED_EMAIL / SEED_PASSWORD).
 * The script is idempotent: re-running it resets the demo user's agents.
 */
import "dotenv/config";

import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client";
import { AGENT_TEMPLATES } from "../src/lib/agents/templates";

const email = process.env.SEED_EMAIL ?? "demo@example.com";
const password = process.env.SEED_PASSWORD ?? "demo-password";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function main() {
  let user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    user = await prisma.user.create({
      data: { id: randomUUID(), email, name: "Demo User", emailVerified: true },
    });
    // Better Auth stores email/password credentials in the `account` table.
    await prisma.account.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        accountId: user.id,
        providerId: "credential",
        password: await hashPassword(password),
      },
    });
    console.log(`Created demo user ${email}`);
  } else {
    console.log(`Demo user ${email} already exists; resetting their agents`);
  }

  await prisma.agent.deleteMany({ where: { userId: user.id } });
  for (const template of AGENT_TEMPLATES) {
    await prisma.agent.create({
      data: {
        userId: user.id,
        name: template.name,
        description: template.description,
        templateId: template.id,
        graph: template.build() as unknown as Prisma.InputJsonValue,
      },
    });
  }
  console.log(`Seeded ${AGENT_TEMPLATES.length} agents. Sign in with ${email} / ${password}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
