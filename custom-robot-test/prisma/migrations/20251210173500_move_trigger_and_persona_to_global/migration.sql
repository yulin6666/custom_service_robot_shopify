-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_UpsellRule" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "minAmount" REAL NOT NULL,
    "discountPercent" REAL NOT NULL,
    "recommendTag" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_UpsellRule" ("createdAt", "discountPercent", "enabled", "id", "minAmount", "name", "recommendTag", "shop", "updatedAt") SELECT "createdAt", "discountPercent", "enabled", "id", "minAmount", "name", "recommendTag", "shop", "updatedAt" FROM "UpsellRule";
DROP TABLE "UpsellRule";
ALTER TABLE "new_UpsellRule" RENAME TO "UpsellRule";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Update UpsellSettings
CREATE TABLE "new_UpsellSettings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "triggerOnCartAdd" BOOLEAN NOT NULL DEFAULT true,
    "triggerOnHesitation" BOOLEAN NOT NULL DEFAULT true,
    "hesitationDelay" INTEGER NOT NULL DEFAULT 5,
    "conversationPersona" TEXT NOT NULL DEFAULT 'friendly-advisor',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_UpsellSettings" ("createdAt", "hesitationDelay", "id", "shop", "updatedAt") SELECT "createdAt", "hesitationDelay", "id", "shop", "updatedAt" FROM "UpsellSettings";
DROP TABLE "UpsellSettings";
ALTER TABLE "new_UpsellSettings" RENAME TO "UpsellSettings";
CREATE UNIQUE INDEX "UpsellSettings_shop_key" ON "UpsellSettings"("shop");
