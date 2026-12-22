DO $migration$ BEGIN
  -- CreateEnum
  CREATE TYPE "ImportFailureReason" AS ENUM ('CONFLICT', 'WORKER_ERROR');

  -- AlterTable
  ALTER TABLE "import_batches" ADD COLUMN     "failure_reason" "ImportFailureReason",
  ADD COLUMN     "file_data" BYTEA,
  ADD COLUMN     "progress" SMALLINT NOT NULL DEFAULT 0;

  -- Los lotes que ya existen terminaron de validarse (o de importarse) antes de la cola.
  UPDATE "import_batches" SET "progress" = 100;
END $migration$;
