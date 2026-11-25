-- Settings → Agents / Chat feature toggles (item 11).
ALTER TABLE "user" ADD COLUMN "agentsEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user" ADD COLUMN "chatEnabled" BOOLEAN NOT NULL DEFAULT true;
