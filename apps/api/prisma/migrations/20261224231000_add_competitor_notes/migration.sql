-- Competitor price notes (F-10): one new table only.

-- CreateTable
CREATE TABLE "competitor_notes" (
    "id" SERIAL NOT NULL,
    "competitor" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "priceEur" DECIMAL(18,2) NOT NULL,
    "checkedOn" DATE NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "competitor_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "competitor_notes_checkedOn_idx" ON "competitor_notes"("checkedOn");

-- CreateIndex
CREATE INDEX "competitor_notes_createdById_idx" ON "competitor_notes"("createdById");

-- AddForeignKey
ALTER TABLE "competitor_notes" ADD CONSTRAINT "competitor_notes_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row level security, as every table (see src/prisma-rls.guard.spec.ts).
ALTER TABLE "competitor_notes" ENABLE ROW LEVEL SECURITY;
