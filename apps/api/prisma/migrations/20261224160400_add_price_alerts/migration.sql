-- Price alerts (F-11): one new table only.

-- CreateTable
CREATE TABLE "price_alerts" (
    "id" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "metalType" "MetalType" NOT NULL,
    "direction" TEXT NOT NULL,
    "priceEur" DECIMAL(18,6) NOT NULL,
    "lastPriceEur" DECIMAL(18,6),
    "lastSeenAt" TIMESTAMPTZ(6),
    "lastNotifiedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "price_alerts_userId_idx" ON "price_alerts"("userId");

-- CreateIndex
CREATE INDEX "price_alerts_metalType_idx" ON "price_alerts"("metalType");

-- AddForeignKey
ALTER TABLE "price_alerts" ADD CONSTRAINT "price_alerts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row level security, as every table (see src/prisma-rls.guard.spec.ts).
ALTER TABLE "price_alerts" ENABLE ROW LEVEL SECURITY;
