DO $migration$ BEGIN
  -- AlterTable
  ALTER TABLE "campaigns" ADD COLUMN     "last_reminder_at" TIMESTAMPTZ(3);
END $migration$;
