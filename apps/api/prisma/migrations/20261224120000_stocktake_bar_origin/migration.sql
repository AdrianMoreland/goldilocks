-- Additive only. Nullable, so rows that exist today and the previous release keep working.
CREATE TYPE "BarOrigin" AS ENUM ('HAND', 'PASTE', 'CARRIED', 'WORKBOOK');

ALTER TABLE "stocktake_bars" ADD COLUMN "origin" "BarOrigin";
