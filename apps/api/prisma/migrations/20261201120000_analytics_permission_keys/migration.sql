-- Analytics permission keys are merged: pricing -> market; sales, customers, orders -> trade; inventory -> stock;
-- chatbot -> assistant.usage. analytics.ops is dropped (its data is now admin-only, and the admin flag needs no row).
-- Keys are plain TEXT columns (no Postgres enum), so no type change is needed: only the stored rows are rewritten.
-- Nothing here touches the schema, so the Prisma client does not need regenerating.

CREATE TEMP TABLE "_permission_key_map" ("old_key" TEXT PRIMARY KEY, "new_key" TEXT);
INSERT INTO "_permission_key_map" ("old_key", "new_key") VALUES
  ('analytics.pricing', 'analytics.market'),
  ('analytics.sales', 'analytics.trade'),
  ('analytics.customers', 'analytics.trade'),
  ('analytics.orders', 'analytics.trade'),
  ('analytics.inventory', 'analytics.stock'),
  ('analytics.chatbot', 'assistant.usage'),
  ('analytics.ops', NULL);

-- Role presets: the four merged keys are admin-only for now, so only ADMIN keeps a row for them. An admin hands them to
-- other roles later in Roles & permissions. ADMIN gets each new key once (several old rows collapse into one).
INSERT INTO "role_permissions" ("role", "key", "updatedAt")
SELECT DISTINCT rp."role", m."new_key", CURRENT_TIMESTAMP
FROM "role_permissions" rp
JOIN "_permission_key_map" m ON m."old_key" = rp."key"
WHERE m."new_key" IS NOT NULL AND rp."role" = 'ADMIN'
ON CONFLICT ("role", "key") DO NOTHING;

-- The old keys go for every role; any non-admin row already on a new key goes too.
DELETE FROM "role_permissions" WHERE "key" IN (SELECT "old_key" FROM "_permission_key_map");
DELETE FROM "role_permissions"
WHERE "role" <> 'ADMIN' AND "key" IN ('analytics.market', 'analytics.trade', 'analytics.stock', 'assistant.usage');

-- ADMIN always holds all four, even if it held none of the old keys.
INSERT INTO "role_permissions" ("role", "key", "updatedAt")
SELECT 'ADMIN'::"UserRole", k."key", CURRENT_TIMESTAMP
FROM (VALUES ('analytics.market'), ('analytics.trade'), ('analytics.stock'), ('assistant.usage')) AS k("key")
ON CONFLICT ("role", "key") DO NOTHING;

-- Personal overrides. The resolver (effectivePermissions in shared-types) skips an override whose end date has passed,
-- then applies the rest one after another, a grant adding the key and a removal deleting it; the rows are read with
-- no ORDER BY, so when a grant and a removal on keys that now merge disagree, the old outcome was left to row order.
-- Rule used here: expired rows are dropped first (they had no effect); if any live row on a merged key is a removal, the
-- person keeps one removal, so nobody gains access they could have lacked; otherwise they keep one grant. Of the rows
-- of the winning kind the one with the latest end date is kept (no end date counts as the latest); ties go to the
-- newest row. An override on analytics.ops is dropped with the key.
DELETE FROM "user_permission_overrides"
WHERE "key" IN (SELECT "old_key" FROM "_permission_key_map")
  AND "expiresAt" IS NOT NULL AND "expiresAt" <= CURRENT_TIMESTAMP;

INSERT INTO "user_permission_overrides" ("userId", "key", "granted", "expiresAt", "reason", "createdBy", "createdAt")
SELECT "userId", "new_key", "granted", "expiresAt", "reason", "createdBy", "createdAt"
FROM (
  SELECT o."userId", m."new_key", o."granted", o."expiresAt", o."reason", o."createdBy", o."createdAt",
         ROW_NUMBER() OVER (
           PARTITION BY o."userId", m."new_key"
           ORDER BY (o."expiresAt" IS NULL) DESC, o."expiresAt" DESC, o."createdAt" DESC
         ) AS "rn"
  FROM (
    SELECT o.*, BOOL_OR(NOT o."granted") OVER (PARTITION BY o."userId", m2."new_key") AS "any_removal"
    FROM "user_permission_overrides" o
    JOIN "_permission_key_map" m2 ON m2."old_key" = o."key"
    WHERE m2."new_key" IS NOT NULL
  ) o
  JOIN "_permission_key_map" m ON m."old_key" = o."key"
  WHERE o."granted" = NOT o."any_removal"
) picked
WHERE "rn" = 1
ON CONFLICT ("userId", "key") DO NOTHING;

DELETE FROM "user_permission_overrides" WHERE "key" IN (SELECT "old_key" FROM "_permission_key_map");

DROP TABLE "_permission_key_map";

-- The Assistant page starts admin-only, like every new page: only ADMIN gets a row.
INSERT INTO "role_permissions" ("role", "key", "updatedAt")
VALUES ('ADMIN'::"UserRole", 'page.assistant', CURRENT_TIMESTAMP)
ON CONFLICT ("role", "key") DO NOTHING;
