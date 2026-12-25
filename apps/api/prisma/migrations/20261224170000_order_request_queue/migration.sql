-- Staff queue for order requests (F-32). Additive and safe for the code before it: four columns and one permission key.
-- The key 'page.order-requests' matches the ADMIN, MANAGER and SALES presets.
-- Undo (only after the API that knows it has been rolled back):
--   DELETE FROM "role_permissions" WHERE "key" = 'page.order-requests';
--   ALTER TABLE "order_requests" DROP COLUMN "status", DROP COLUMN "staffNote", DROP COLUMN "updatedAt", DROP COLUMN "updatedBy";

-- AlterTable
ALTER TABLE "order_requests" ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'new',
ADD COLUMN     "staffNote" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "updatedAt" TIMESTAMPTZ(6),
ADD COLUMN     "updatedBy" TEXT;

INSERT INTO "role_permissions" ("role", "key", "updatedAt")
VALUES
  ('ADMIN'::"UserRole", 'page.order-requests', CURRENT_TIMESTAMP),
  ('MANAGER'::"UserRole", 'page.order-requests', CURRENT_TIMESTAMP),
  ('SALES'::"UserRole", 'page.order-requests', CURRENT_TIMESTAMP)
ON CONFLICT ("role", "key") DO NOTHING;
