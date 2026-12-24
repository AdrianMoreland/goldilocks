-- Sales rules (F-53, stage 2): three new tables and two new permission keys. Additive only.
-- Rollback (manual): DROP TABLE "rules", "rule_set_versions", "rule_sets";
--   DELETE FROM "role_permissions" WHERE "key" IN ('rules.edit', 'rules.publish');

-- CreateTable
CREATE TABLE "rule_sets" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rule_sets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rule_set_versions" (
    "id" SERIAL NOT NULL,
    "ruleSetId" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "effectiveFrom" TIMESTAMPTZ(6),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "publishedBy" TEXT,
    "publishedAt" TIMESTAMPTZ(6),
    "rolledBackBy" TEXT,
    "rolledBackAt" TIMESTAMPTZ(6),

    CONSTRAINT "rule_set_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rules" (
    "id" SERIAL NOT NULL,
    "versionId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "branch" TEXT,
    "ruleKey" TEXT,
    "position" INTEGER NOT NULL,
    "offerId" TEXT,
    "offerKind" TEXT,
    "productId" TEXT,
    "otherProductId" TEXT,
    "quantity" INTEGER,
    "premiumMode" TEXT,
    "premiumPercent" DECIMAL(7,4),
    "maxBudget" DECIMAL(12,2),
    "minPremiumPercent" DECIMAL(7,4),
    "condition" JSONB,
    "effectiveFrom" TIMESTAMPTZ(6),
    "effectiveUntil" TIMESTAMPTZ(6),

    CONSTRAINT "rules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rule_sets_key_key" ON "rule_sets"("key");

-- CreateIndex
CREATE UNIQUE INDEX "rule_set_versions_ruleSetId_version_key" ON "rule_set_versions"("ruleSetId", "version");

-- CreateIndex
CREATE INDEX "rules_versionId_idx" ON "rules"("versionId");

-- AddForeignKey
ALTER TABLE "rule_set_versions" ADD CONSTRAINT "rule_set_versions_ruleSetId_fkey" FOREIGN KEY ("ruleSetId") REFERENCES "rule_sets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "rules" ADD CONSTRAINT "rules_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "rule_set_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A set holds at most one draft, also when two first saves arrive together. Prisma's schema cannot say this.
CREATE UNIQUE INDEX "rule_set_versions_one_draft_key" ON "rule_set_versions"("ruleSetId") WHERE "status" = 'draft';

ALTER TABLE "rule_sets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "rule_set_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "rules" ENABLE ROW LEVEL SECURITY;

-- The one rule set of the Rules hub.
INSERT INTO "rule_sets" ("key") VALUES ('sales') ON CONFLICT ("key") DO NOTHING;

-- Managers and admins edit and publish (owner decision 2026-11-19). Matches DEFAULT_ROLE_PERMISSIONS.
INSERT INTO "role_permissions" ("role", "key", "updatedAt")
VALUES
  ('ADMIN'::"UserRole", 'rules.edit', CURRENT_TIMESTAMP),
  ('ADMIN'::"UserRole", 'rules.publish', CURRENT_TIMESTAMP),
  ('MANAGER'::"UserRole", 'rules.edit', CURRENT_TIMESTAMP),
  ('MANAGER'::"UserRole", 'rules.publish', CURRENT_TIMESTAMP)
ON CONFLICT ("role", "key") DO NOTHING;
