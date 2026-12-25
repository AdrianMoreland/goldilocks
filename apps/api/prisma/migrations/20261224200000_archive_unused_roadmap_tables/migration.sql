-- The two tables of the retired roadmap sync are no longer read or written. They are moved out of `public`
-- into `archive` with every row, index and sequence; nothing is dropped, renamed or rewritten.
-- Row level security stays on and table grants travel with the tables. `archive` grants no USAGE to any
-- other role (anon, authenticated, service_role), and the Supabase REST API does not serve it.
--
-- Reverse (manual):
--   ALTER TABLE "archive"."roadmap_sync_state" SET SCHEMA "public";
--   ALTER TABLE "archive"."roadmap_snapshot" SET SCHEMA "public";

CREATE SCHEMA IF NOT EXISTS "archive";

ALTER TABLE "public"."roadmap_sync_state" SET SCHEMA "archive";
ALTER TABLE "public"."roadmap_snapshot" SET SCHEMA "archive";
