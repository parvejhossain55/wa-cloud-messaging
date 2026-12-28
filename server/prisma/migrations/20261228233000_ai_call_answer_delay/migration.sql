ALTER TABLE "devices"
  ADD COLUMN IF NOT EXISTS "ai_call_answer_delay_sec" INTEGER NOT NULL DEFAULT 4;
