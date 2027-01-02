DO $migration$ BEGIN
  -- AlterTable
  ALTER TABLE "campaigns" ADD COLUMN     "stages" JSONB NOT NULL DEFAULT '[]';
END $migration$;
