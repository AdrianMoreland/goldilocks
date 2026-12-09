-- Branch contact details for the knowledge assistant's getBranch tool.
-- Additive only: two nullable columns, nothing existing changes.
ALTER TABLE "branches" ADD COLUMN "phone" TEXT,
ADD COLUMN "openingHours" TEXT;
