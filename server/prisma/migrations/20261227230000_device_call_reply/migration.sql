ALTER TABLE "devices"
  ADD COLUMN IF NOT EXISTS "call_reply_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "call_auto_reject" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "call_reply_on_missed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "call_reply_message" TEXT,
  ADD COLUMN IF NOT EXISTS "call_reply_start_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "call_reply_end_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "call_reply_cooldown_min" INTEGER NOT NULL DEFAULT 15;
