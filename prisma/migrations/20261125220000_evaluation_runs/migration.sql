-- Evaluations (n8n-style, item 9): one row per evaluation run of a workflow
-- against a test dataset; per-row results (inputs/outputs/metrics) as JSON.
CREATE TABLE "evaluation_run" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tableId" TEXT,
    "tableName" TEXT NOT NULL DEFAULT '',
    "results" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evaluation_run_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "evaluation_run_agentId_createdAt_idx" ON "evaluation_run"("agentId", "createdAt");

ALTER TABLE "evaluation_run" ADD CONSTRAINT "evaluation_run_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
