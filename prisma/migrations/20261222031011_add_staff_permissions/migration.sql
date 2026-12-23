-- CreateEnum
CREATE TYPE "StaffPermission" AS ENUM ('PRODUCT_CREATE');

-- AlterTable
ALTER TABLE "StaffUser" ADD COLUMN     "permissions" "StaffPermission"[] DEFAULT ARRAY[]::"StaffPermission"[];
