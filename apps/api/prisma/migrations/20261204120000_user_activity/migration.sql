-- Staff activity for the Admin Console's Activity tab: page views and actions, and active time per hour.
-- Additive only: two new tables, nothing existing changes.

CREATE TABLE "user_activity" (
    "id" BIGSERIAL NOT NULL,
    "at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "action" TEXT,
    "detail" TEXT,
    CONSTRAINT "user_activity_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "user_activity_at_idx" ON "user_activity"("at");
CREATE INDEX "user_activity_userId_at_idx" ON "user_activity"("userId", "at");
ALTER TABLE "user_activity" ADD CONSTRAINT "user_activity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "user_active_hours" (
    "userId" TEXT NOT NULL,
    "hour" TIMESTAMPTZ(6) NOT NULL,
    "seconds" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "user_active_hours_pkey" PRIMARY KEY ("userId", "hour")
);
CREATE INDEX "user_active_hours_hour_idx" ON "user_active_hours"("hour");
ALTER TABLE "user_active_hours" ADD CONSTRAINT "user_active_hours_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
