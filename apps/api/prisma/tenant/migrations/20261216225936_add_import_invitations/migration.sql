DO $migration$ BEGIN
  -- AlterTable
  ALTER TABLE "import_batches" ADD COLUMN     "invitations_sent" INTEGER,
  ADD COLUMN     "invitations_sent_at" TIMESTAMPTZ(3);
END $migration$;
