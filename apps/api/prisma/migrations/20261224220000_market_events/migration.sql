-- Market event calendar (F-11): one new table only.
-- Rollback (manual): DROP TABLE "market_events";

-- CreateTable
CREATE TABLE "market_events" (
    "id" SERIAL NOT NULL,
    "date" DATE NOT NULL,
    "title" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "market_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "market_events_date_idx" ON "market_events"("date");

ALTER TABLE "market_events" ENABLE ROW LEVEL SECURITY;
