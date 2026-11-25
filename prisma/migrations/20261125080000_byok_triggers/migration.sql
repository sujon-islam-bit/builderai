-- AlterTable
ALTER TABLE "user" ADD COLUMN "byokEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "byokKey" TEXT,
ADD COLUMN "byokModel" TEXT,
ADD COLUMN "byokProvider" TEXT;

-- CreateTable
CREATE TABLE "agent_trigger" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "input" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "timeOfDay" TEXT NOT NULL,
    "daysOfWeek" INTEGER[],
    "timezone" TEXT NOT NULL,
    "nextRunAt" TIMESTAMP(3) NOT NULL,
    "lastRunAt" TIMESTAMP(3),
    "lastStatus" TEXT,
    "pausedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_trigger_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agent_trigger_enabled_nextRunAt_idx" ON "agent_trigger"("enabled", "nextRunAt");

-- CreateIndex
CREATE INDEX "agent_trigger_userId_idx" ON "agent_trigger"("userId");

-- AddForeignKey
ALTER TABLE "agent_trigger" ADD CONSTRAINT "agent_trigger_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_trigger" ADD CONSTRAINT "agent_trigger_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
