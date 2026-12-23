-- CreateTable
CREATE TABLE "platform_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "allow_signups" BOOLEAN NOT NULL DEFAULT true,
    "default_plan_slug" TEXT NOT NULL DEFAULT 'free',
    "announcement_enabled" BOOLEAN NOT NULL DEFAULT false,
    "announcement_text" TEXT NOT NULL DEFAULT '',
    "announcement_tone" TEXT NOT NULL DEFAULT 'info',
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("id")
);
