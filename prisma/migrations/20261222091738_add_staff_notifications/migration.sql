-- CreateEnum
CREATE TYPE "StaffNotificationKind" AS ENUM ('STAFF_REQUEST', 'ORDER_REQUEST');

-- AlterEnum
ALTER TYPE "StaffPermission" ADD VALUE 'ORDER_REVIEW';

-- CreateTable
CREATE TABLE "StaffNotification" (
    "id" SERIAL NOT NULL,
    "kind" "StaffNotificationKind" NOT NULL,
    "referenceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StaffNotification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffNotificationRead" (
    "staffUserId" INTEGER NOT NULL,
    "notificationId" INTEGER NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StaffNotificationRead_pkey" PRIMARY KEY (
        "staffUserId",
        "notificationId"
    )
);

-- CreateIndex
CREATE INDEX "StaffNotification_kind_createdAt_idx" ON "StaffNotification" ("kind", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "StaffNotification_kind_referenceId_key" ON "StaffNotification" ("kind", "referenceId");

-- AddForeignKey
ALTER TABLE "StaffNotificationRead"
ADD CONSTRAINT "StaffNotificationRead_staffUserId_fkey" FOREIGN KEY ("staffUserId") REFERENCES "StaffUser" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffNotificationRead"
ADD CONSTRAINT "StaffNotificationRead_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "StaffNotification" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "StaffNotification" ("kind", "referenceId", "createdAt")
SELECT 'STAFF_REQUEST'::"StaffNotificationKind", "id"::text, "requestedAt"
FROM "StaffAccountRequest"
WHERE "status" = 'PENDING'
ON CONFLICT ("kind", "referenceId") DO NOTHING;