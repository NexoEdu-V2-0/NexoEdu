DO $migration$ BEGIN
  -- AlterTable
  ALTER TABLE "import_batches" ADD COLUMN     "unchanged_count" INTEGER;
END $migration$;
