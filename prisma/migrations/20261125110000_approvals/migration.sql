-- CreateTable
CREATE TABLE "approval_request" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "agentId" TEXT,
    "agentName" TEXT NOT NULL,
    "conversationId" TEXT,
    "trigger" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "nodeLabel" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "previewText" TEXT NOT NULL,
    "graph" JSONB NOT NULL,
    "state" JSONB NOT NULL,
    "creditUsageId" TEXT,
    "creditSource" TEXT,
    "hadReply" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "approval_request_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "approval_request_userId_status_idx" ON "approval_request"("userId", "status");

-- CreateIndex
CREATE INDEX "approval_request_runId_idx" ON "approval_request"("runId");

-- AddForeignKey
ALTER TABLE "approval_request" ADD CONSTRAINT "approval_request_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
