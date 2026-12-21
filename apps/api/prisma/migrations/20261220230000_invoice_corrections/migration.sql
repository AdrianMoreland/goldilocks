-- Invoice corrections (roadmap F-57, slice S2): two tables and one enum. Additive; no existing column changes.
-- Rollback: DROP TABLE "bc_follow_ups"; DROP TABLE "invoice_corrections"; DROP TYPE "BcFollowUpState";
-- CreateEnum
CREATE TYPE "BcFollowUpState" AS ENUM ('BC_PENDING', 'BC_DONE');
-- CreateTable
CREATE TABLE "invoice_corrections" (
    "id" SERIAL NOT NULL,
    "invoiceNo" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "recordId" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "edits" JSONB NOT NULL,
    "sha256" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "invoice_corrections_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "bc_follow_ups" (
    "id" SERIAL NOT NULL,
    "correctionId" INTEGER NOT NULL,
    "state" "BcFollowUpState" NOT NULL DEFAULT 'BC_PENDING',
    "doneBy" TEXT,
    "doneAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "bc_follow_ups_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE UNIQUE INDEX "invoice_corrections_recordId_key" ON "invoice_corrections"("recordId");
-- CreateIndex
CREATE UNIQUE INDEX "invoice_corrections_invoiceNo_version_key" ON "invoice_corrections"("invoiceNo", "version");
-- CreateIndex
CREATE INDEX "invoice_corrections_createdAt_idx" ON "invoice_corrections"("createdAt" DESC);
-- CreateIndex
CREATE UNIQUE INDEX "bc_follow_ups_correctionId_key" ON "bc_follow_ups"("correctionId");
-- CreateIndex
CREATE INDEX "bc_follow_ups_state_createdAt_idx" ON "bc_follow_ups"("state", "createdAt");
-- AddForeignKey
ALTER TABLE "invoice_corrections" ADD CONSTRAINT "invoice_corrections_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "document_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "bc_follow_ups" ADD CONSTRAINT "bc_follow_ups_correctionId_fkey" FOREIGN KEY ("correctionId") REFERENCES "invoice_corrections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row level security, as every table (see src/prisma-rls.guard.spec.ts).
ALTER TABLE "invoice_corrections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bc_follow_ups" ENABLE ROW LEVEL SECURITY;
