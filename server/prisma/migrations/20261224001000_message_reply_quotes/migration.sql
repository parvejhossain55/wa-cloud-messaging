-- Add native reply quote columns to messages (additive, preserves all existing rows)
ALTER TABLE "messages"
  ADD COLUMN "reply_to_id" INTEGER,
  ADD COLUMN "reply_sender" TEXT,
  ADD COLUMN "reply_preview" TEXT;
