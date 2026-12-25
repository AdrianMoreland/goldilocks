-- Market news page (F-22), for every role. Additive: only inserts preset rows.
-- Rollback (manual): DELETE FROM "role_permissions" WHERE "key" = 'page.news';
INSERT INTO "role_permissions" ("role", "key") VALUES
  ('ADMIN', 'page.news'), ('MANAGER', 'page.news'), ('SALES', 'page.news'), ('ACCOUNTING', 'page.news'), ('AUDITOR', 'page.news')
ON CONFLICT DO NOTHING;
