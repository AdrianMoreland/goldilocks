-- Bag-ready ticks for the collections board. Additive: one new table. Holds an order id, a check name and who ticked it.
-- Undo: DROP TABLE "collection_checks"; (only after the API that knows it has been rolled back).

-- CreateTable
CREATE TABLE "collection_checks" (
    "tradeId" INTEGER NOT NULL,
    "item" TEXT NOT NULL,
    "by" TEXT NOT NULL,
    "at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "collection_checks_pkey" PRIMARY KEY ("tradeId", "item")
);

-- AddForeignKey
ALTER TABLE "collection_checks" ADD CONSTRAINT "collection_checks_tradeId_fkey" FOREIGN KEY ("tradeId") REFERENCES "trades"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row level security, as every table (see src/prisma-rls.guard.spec.ts).
ALTER TABLE "collection_checks" ENABLE ROW LEVEL SECURITY;
