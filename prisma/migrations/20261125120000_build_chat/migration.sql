-- CreateTable
CREATE TABLE "builder_chat" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "builder_chat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "builder_message" (
    "id" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "role" "MessageRole" NOT NULL,
    "content" TEXT NOT NULL,
    "createdAgentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "builder_message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "builder_chat_userId_updatedAt_idx" ON "builder_chat"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "builder_message_chatId_createdAt_idx" ON "builder_message"("chatId", "createdAt");

-- AddForeignKey
ALTER TABLE "builder_chat" ADD CONSTRAINT "builder_chat_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "builder_message" ADD CONSTRAINT "builder_message_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "builder_chat"("id") ON DELETE CASCADE ON UPDATE CASCADE;
