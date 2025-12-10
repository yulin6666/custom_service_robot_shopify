-- CreateTable
CREATE TABLE "UpsellSettings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "hesitationDelay" INTEGER NOT NULL DEFAULT 5,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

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
    "triggerOnCartAdd" BOOLEAN NOT NULL DEFAULT true,
    "triggerOnHesitation" BOOLEAN NOT NULL DEFAULT false,
    "conversationPersona" TEXT NOT NULL DEFAULT 'friendly-advisor',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_UpsellRule" ("createdAt", "discountPercent", "enabled", "id", "minAmount", "name", "recommendTag", "shop", "updatedAt") SELECT "createdAt", "discountPercent", "enabled", "id", "minAmount", "name", "recommendTag", "shop", "updatedAt" FROM "UpsellRule";
DROP TABLE "UpsellRule";
ALTER TABLE "new_UpsellRule" RENAME TO "UpsellRule";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "UpsellSettings_shop_key" ON "UpsellSettings"("shop");
