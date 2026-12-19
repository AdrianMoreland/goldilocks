-- Assistant usage detail (roadmap O-08, owner-approved 2026-12-18). Additive: three nullable columns, no backfill, no
-- table rewrite; rows written before this stay null. No personal data: two counts and a configuration word.
--   cacheWriteInputTokens  input tokens written to the vendor's prompt cache (cost breakdown without the server logs)
--   modelCalls             billed model calls for the message (why tool questions use about twice the input tokens)
--   effort                 the AI_EFFORT setting the calls were made with
-- Rollback: ALTER TABLE "ai_question_logs" DROP COLUMN "cacheWriteInputTokens", DROP COLUMN "modelCalls", DROP COLUMN "effort";
ALTER TABLE "ai_question_logs" ADD COLUMN IF NOT EXISTS "cacheWriteInputTokens" INTEGER;
ALTER TABLE "ai_question_logs" ADD COLUMN IF NOT EXISTS "modelCalls" INTEGER;
ALTER TABLE "ai_question_logs" ADD COLUMN IF NOT EXISTS "effort" TEXT;
