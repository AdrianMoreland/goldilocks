-- Assistant access (roadmap F-47; decisions D-24 and D-25, owner-approved 2026-12-18). Data only, additive, safe to re-run.
-- Two new permission keys: 'assistant.use' (ask about procedures) and 'assistant.draft' (draft Email and WhatsApp replies,
-- which sends the customer's message to the model). Every staff role may ask; drafting is preset for the roles that
-- answer customers. Accounting and Auditor get drafting only through a per-person grant in Roles & permissions.
-- Nothing is removed: no existing user loses what they can do today (the branch rule keeps UK and Spain out in code).
-- Rollback: DELETE FROM "role_permissions" WHERE "key" IN ('assistant.use', 'assistant.draft');
INSERT INTO "role_permissions" ("role", "key", "updatedAt")
VALUES
  ('ADMIN'::"UserRole", 'assistant.use', CURRENT_TIMESTAMP),
  ('MANAGER'::"UserRole", 'assistant.use', CURRENT_TIMESTAMP),
  ('SALES'::"UserRole", 'assistant.use', CURRENT_TIMESTAMP),
  ('ACCOUNTING'::"UserRole", 'assistant.use', CURRENT_TIMESTAMP),
  ('AUDITOR'::"UserRole", 'assistant.use', CURRENT_TIMESTAMP),
  ('ADMIN'::"UserRole", 'assistant.draft', CURRENT_TIMESTAMP),
  ('MANAGER'::"UserRole", 'assistant.draft', CURRENT_TIMESTAMP),
  ('SALES'::"UserRole", 'assistant.draft', CURRENT_TIMESTAMP)
ON CONFLICT ("role", "key") DO NOTHING;
