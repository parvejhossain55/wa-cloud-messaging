ALTER TABLE "devices"
  ADD COLUMN IF NOT EXISTS "ai_call_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "ai_call_voice" TEXT NOT NULL DEFAULT 'Fola',
  ADD COLUMN IF NOT EXISTS "ai_call_greeting" TEXT,
  ADD COLUMN IF NOT EXISTS "ai_call_prompt" TEXT,
  ADD COLUMN IF NOT EXISTS "ai_call_model" TEXT NOT NULL DEFAULT 'gemini-live-1';
