-- Customer documents (roadmap F-57, slice S1). Data only, additive, safe to re-run.
-- Two new permission keys for the ADMIN role: 'page.documents' (the Documents tab) and 'documents.generate' (make a
-- customer document). The third key, 'documents.correct-invoice', is deliberately granted to no role row: it stays
-- off until the accountant's answer on correcting issued invoices is recorded. The admin flag still holds every key.
-- MANAGER, SALES and the other roles get nothing; an admin hands the keys over in Roles & permissions.
-- Rollback: DELETE FROM "role_permissions" WHERE "key" IN ('page.documents', 'documents.generate');
INSERT INTO "role_permissions" ("role", "key", "updatedAt")
VALUES
  ('ADMIN'::"UserRole", 'page.documents', CURRENT_TIMESTAMP),
  ('ADMIN'::"UserRole", 'documents.generate', CURRENT_TIMESTAMP)
ON CONFLICT ("role", "key") DO NOTHING;
