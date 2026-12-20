-- Customer documents (roadmap F-57, slice S1): two tables. Additive; no existing table changes except the Customer back-relation (no column).
-- Rollback: DROP TABLE "document_files"; DROP TABLE "document_records"; DROP TYPE "DocumentKind";
-- CreateEnum
CREATE TYPE "DocumentKind" AS ENUM ('CERTIFICATE', 'RECAP', 'INVOICE_CORRECTION');
-- CreateTable
CREATE TABLE "document_records" (
    "id" SERIAL NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "customerId" INTEGER,
    "invoiceRefs" TEXT[],
    "draft" JSONB NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retainUntil" DATE,
    CONSTRAINT "document_records_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "document_files" (
    "id" SERIAL NOT NULL,
    "recordId" INTEGER NOT NULL,
    "content" BYTEA NOT NULL,
    "sha256" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "document_files_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "document_records_customerId_createdAt_idx" ON "document_records"("customerId", "createdAt" DESC);
-- CreateIndex
CREATE INDEX "document_records_retainUntil_idx" ON "document_records"("retainUntil");
-- CreateIndex
CREATE UNIQUE INDEX "document_files_recordId_key" ON "document_files"("recordId");
-- AddForeignKey
ALTER TABLE "document_records" ADD CONSTRAINT "document_records_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "document_files" ADD CONSTRAINT "document_files_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "document_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row level security, as every table (see src/prisma-rls.guard.spec.ts).
ALTER TABLE "document_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "document_files" ENABLE ROW LEVEL SECURITY;
