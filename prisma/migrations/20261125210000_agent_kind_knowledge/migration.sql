-- Standalone Agents (n8n's Agents product): workflows and agents are the
-- same row; `kind` says which surface owns the row.
ALTER TABLE "agent" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'workflow';

-- Knowledge files for standalone agents (text extracted at upload time).
CREATE TABLE "agent_knowledge" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_knowledge_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "agent_knowledge_agentId_idx" ON "agent_knowledge"("agentId");

ALTER TABLE "agent_knowledge" ADD CONSTRAINT "agent_knowledge_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
