-- AlterTable
ALTER TABLE "district_campaigns" ADD COLUMN     "criteria_gender_codes" TEXT[] DEFAULT ARRAY[]::TEXT[];
