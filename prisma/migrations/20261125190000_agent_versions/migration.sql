-- Version history: one snapshot row per save/publish of a workflow's canvas.
CREATE TABLE "agent_version" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "graph" JSONB NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'save',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_version_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "agent_version_agentId_createdAt_idx" ON "agent_version"("agentId", "createdAt");

ALTER TABLE "agent_version" ADD CONSTRAINT "agent_version_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
