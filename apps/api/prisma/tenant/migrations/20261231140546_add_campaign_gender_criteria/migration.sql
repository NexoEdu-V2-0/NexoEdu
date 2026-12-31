DO $migration$ BEGIN
  -- AlterTable
  ALTER TABLE "campaigns" ADD COLUMN     "criteria_gender_codes" TEXT[] DEFAULT ARRAY[]::TEXT[];
END $migration$;
