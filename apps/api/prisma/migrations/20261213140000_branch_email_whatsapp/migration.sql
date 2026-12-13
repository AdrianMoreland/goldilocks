-- Branch email and WhatsApp number for the knowledge assistant's getBranch tool.
-- Additive only: two nullable columns, nothing existing changes.
ALTER TABLE "branches" ADD COLUMN "email" TEXT,
ADD COLUMN "whatsapp" TEXT;
