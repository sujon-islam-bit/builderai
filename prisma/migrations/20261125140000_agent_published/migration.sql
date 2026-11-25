ALTER TABLE "agent" ADD COLUMN "published" BOOLEAN NOT NULL DEFAULT false;
UPDATE "agent" SET "published" = true;
