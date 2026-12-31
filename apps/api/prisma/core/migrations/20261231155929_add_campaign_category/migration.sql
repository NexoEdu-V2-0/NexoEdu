-- CreateEnum
CREATE TYPE "CampaignCategory" AS ENUM ('DATA_UPDATE', 'HEALTH', 'EDUCATION', 'EMPLOYMENT', 'CULTURE_SPORTS', 'OTHER');

-- AlterTable
ALTER TABLE "district_campaigns" ADD COLUMN     "category" "CampaignCategory" NOT NULL DEFAULT 'DATA_UPDATE';
