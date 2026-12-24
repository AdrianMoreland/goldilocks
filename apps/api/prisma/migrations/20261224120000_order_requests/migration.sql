-- Website order requests. Additive: one new table. Nothing is written to it unless ORDER_REQUESTS_ENABLED is "true".
-- Undo: DROP TABLE "order_requests"; (only after the API that knows it has been rolled back).

-- CreateTable
CREATE TABLE "order_requests" (
    "id" SERIAL NOT NULL,
    "reference" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "branch" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "paymentMethod" TEXT NOT NULL,
    "lines" JSONB NOT NULL,
    "indicativeTotal" DECIMAL(14,4) NOT NULL,
    "spotAsOf" TIMESTAMPTZ(6) NOT NULL,
    "pricesStale" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "order_requests_reference_key" ON "order_requests"("reference");

-- Row level security, as every table (see src/prisma-rls.guard.spec.ts).
ALTER TABLE "order_requests" ENABLE ROW LEVEL SECURITY;
