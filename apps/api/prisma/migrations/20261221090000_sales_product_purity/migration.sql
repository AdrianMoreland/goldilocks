-- Product purity (roadmap F-57): the fineness printed on customer certificates, stored on each sales product so staff
-- do not retype it. Additive: one nullable column. The values below are a first pass for review; a product that is not
-- listed stays NULL and the certificate form still asks for it.
-- Rollback: ALTER TABLE "sales_products" DROP COLUMN "purityPermille";
ALTER TABLE "sales_products" ADD COLUMN "purityPermille" DECIMAL(5,1);

-- Gold: old coins at 900 (Latin Union francs, Swiss Vreneli, Austrian Corona, German Mark, Mexican, Russian, US).
UPDATE "sales_products" SET "purityPermille" = 900
WHERE "metal" = 'GOLD' AND "purityPermille" IS NULL
  AND "name" ~* '(french franc|swiss franc|corona|german 20 mark|mexican|rouble|^us \$)';
-- Gold: Austrian ducat at 986.
UPDATE "sales_products" SET "purityPermille" = 986
WHERE "metal" = 'GOLD' AND "purityPermille" IS NULL AND "name" ~* 'ducat';
-- Gold: 22 carat coins at 916.7 (American Eagle, Krugerrand, Sovereign, Saudi Guinea, South African Rand).
UPDATE "sales_products" SET "purityPermille" = 916.7
WHERE "metal" = 'GOLD' AND "purityPermille" IS NULL
  AND "name" ~* '(american eagle|krugerrand|sovereign|saudi guinea|south african)';
-- Gold: Turkish 100 Kurush at 916.
UPDATE "sales_products" SET "purityPermille" = 916.0
WHERE "metal" = 'GOLD' AND "purityPermille" IS NULL AND "name" ~* 'turkish';
-- Gold: Panda at 999.
UPDATE "sales_products" SET "purityPermille" = 999.0
WHERE "metal" = 'GOLD' AND "purityPermille" IS NULL AND "name" ~* 'panda';
-- Gold: modern bullion coins at 999.9 (Maple Leaf, Philharmonic, Kangaroo, Britannia, Buffalo, Lunar, Angel).
UPDATE "sales_products" SET "purityPermille" = 999.9
WHERE "metal" = 'GOLD' AND "purityPermille" IS NULL
  AND "name" ~* '(maple leaf|philharmonic|kangaroo|britannia|buffalo|lunar|angel)';
-- Gold: refiner bars and mixed bars at 999.9 (platinum rows filed under gold are left alone).
UPDATE "sales_products" SET "purityPermille" = 999.9
WHERE "metal" = 'GOLD' AND "purityPermille" IS NULL AND "name" !~* 'platinum'
  AND ("refinery" IS NOT NULL OR "name" ~* ' bars?$' OR "name" ~* '^1oz mixed bar' OR "name" ~* '^[0-9/]+oz pamp suisse$');

-- Silver: bullion coins and bars at 999 (the two mixed coin lots and the Ten Pence are left for a person to set).
UPDATE "sales_products" SET "purityPermille" = 999.0
WHERE "metal" = 'SILVER' AND "purityPermille" IS NULL
  AND "name" !~* '(ten pence|^1kg silver coins|^2oz silver coins)';
