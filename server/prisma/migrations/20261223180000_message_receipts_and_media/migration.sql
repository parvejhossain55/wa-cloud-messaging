-- AlterEnum
ALTER TYPE "MessageStatus" ADD VALUE IF NOT EXISTS 'delivered';
ALTER TYPE "MessageStatus" ADD VALUE IF NOT EXISTS 'read';

-- AlterEnum
ALTER TYPE "MediaType" ADD VALUE IF NOT EXISTS 'audio';
ALTER TYPE "MediaType" ADD VALUE IF NOT EXISTS 'video';
ALTER TYPE "MediaType" ADD VALUE IF NOT EXISTS 'sticker';

-- AlterTable
ALTER TABLE "messages"
  ADD COLUMN IF NOT EXISTS "delivered_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "read_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "messages_device_id_wa_message_id_idx"
  ON "messages"("device_id", "wa_message_id");
