-- Customer documents (roadmap F-57, slice S1). Data only, additive, safe to re-run.
-- Three new permission keys for the ADMIN role, matching the ADMIN preset (it holds every key): 'page.documents' (the
-- Documents tab), 'documents.generate' (make a customer document) and 'documents.correct-invoice'. Correcting issued
-- invoices has no screen yet; the key is for the later correction slice, and no role other than ADMIN gets it. Do not
-- hand it to anyone until the accountant's answer on correcting invoices is recorded.
-- MANAGER, SALES and the other roles get nothing; an admin hands the keys over in Roles & permissions.
-- Rollback: DELETE FROM "role_permissions" WHERE "key" IN ('page.documents', 'documents.generate', 'documents.correct-invoice');
INSERT INTO "role_permissions" ("role", "key", "updatedAt")
VALUES
  ('ADMIN'::"UserRole", 'page.documents', CURRENT_TIMESTAMP),
  ('ADMIN'::"UserRole", 'documents.generate', CURRENT_TIMESTAMP),
  ('ADMIN'::"UserRole", 'documents.correct-invoice', CURRENT_TIMESTAMP)
ON CONFLICT ("role", "key") DO NOTHING;
