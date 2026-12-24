-- Account-level API key and webhook URL
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "api_key" TEXT,
  ADD COLUMN IF NOT EXISTS "webhook_url" TEXT;

UPDATE "users"
SET "api_key" = 'wac_' || md5(random()::text || clock_timestamp()::text || id) || substr(md5(id || random()::text), 1, 16)
WHERE "api_key" IS NULL;

ALTER TABLE "users"
  ALTER COLUMN "api_key" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "users_api_key_key" ON "users"("api_key");

ALTER TABLE "devices"
  ALTER COLUMN "api_key" DROP NOT NULL;
