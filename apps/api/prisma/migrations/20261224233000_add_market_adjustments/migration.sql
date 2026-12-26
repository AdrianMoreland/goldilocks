-- Shared market-mode percentages: one new table only. No rows are inserted: a metal group without a
-- row uses the defaults in shared-types, which are the figures the app already used.

-- CreateTable
CREATE TABLE "market_adjustments" (
    "metalGroup" TEXT NOT NULL,
    "wkdBuy" DECIMAL(8,6) NOT NULL,
    "wkdSell" DECIMAL(8,6) NOT NULL,
    "volBuy" DECIMAL(8,6) NOT NULL,
    "volSell" DECIMAL(8,6) NOT NULL,
    "shortageBuyReduction" DECIMAL(8,6) NOT NULL,
    "shortageSellIncrease" DECIMAL(8,6) NOT NULL,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "market_adjustments_pkey" PRIMARY KEY ("metalGroup")
);

-- Row level security, as every table (see src/prisma-rls.guard.spec.ts).
ALTER TABLE "market_adjustments" ENABLE ROW LEVEL SECURITY;
