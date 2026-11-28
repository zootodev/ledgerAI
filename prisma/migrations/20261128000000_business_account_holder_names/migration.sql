-- AlterTable
ALTER TABLE "businesses" ADD COLUMN "account_holder_names" TEXT[] NOT NULL DEFAULT '{}';
