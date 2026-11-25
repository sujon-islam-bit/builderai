-- Variables + Data tables (n8n Overview tabs): named values usable across
-- workflows, and user tables with typed columns and rows.
CREATE TABLE "variable" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'personal',
    "projectId" TEXT,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "variable_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "variable_userId_scope_idx" ON "variable"("userId", "scope");

ALTER TABLE "variable" ADD CONSTRAINT "variable_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "variable" ADD CONSTRAINT "variable_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "data_table" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "projectId" TEXT,
    "name" TEXT NOT NULL,
    "columns" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "data_table_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "data_table_userId_idx" ON "data_table"("userId");

ALTER TABLE "data_table" ADD CONSTRAINT "data_table_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "data_table" ADD CONSTRAINT "data_table_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "data_table_row" (
    "id" TEXT NOT NULL,
    "tableId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "data_table_row_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "data_table_row_tableId_createdAt_idx" ON "data_table_row"("tableId", "createdAt");

ALTER TABLE "data_table_row" ADD CONSTRAINT "data_table_row_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "data_table"("id") ON DELETE CASCADE ON UPDATE CASCADE;
