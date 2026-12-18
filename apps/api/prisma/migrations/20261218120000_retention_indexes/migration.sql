-- Supports the daily retention delete (RetentionService). fetch_attempts("attemptedAt") and audit_log("at") are
-- already indexed; IF NOT EXISTS keeps this safe either way. Partial index: only read notifications are ever pruned.
CREATE INDEX IF NOT EXISTS "fetch_attempts_attemptedAt_idx" ON "fetch_attempts"("attemptedAt");
CREATE INDEX IF NOT EXISTS "audit_log_at_idx" ON "audit_log"("at" DESC);
CREATE INDEX IF NOT EXISTS "notifications_readAt_idx" ON "notifications"("readAt") WHERE "readAt" IS NOT NULL;
