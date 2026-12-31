DO $migration$ BEGIN
  -- CreateEnum
  CREATE TYPE "CampaignCategory" AS ENUM ('DATA_UPDATE', 'HEALTH', 'EDUCATION', 'EMPLOYMENT', 'CULTURE_SPORTS', 'OTHER');

  -- AlterTable
  ALTER TABLE "campaigns" ADD COLUMN     "category" "CampaignCategory" NOT NULL DEFAULT 'DATA_UPDATE';
END $migration$;
