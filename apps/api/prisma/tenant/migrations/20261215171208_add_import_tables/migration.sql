DO $migration$ BEGIN
  -- CreateEnum
  CREATE TYPE "ImportStatus" AS ENUM ('VALIDATING', 'INVALID', 'VALID', 'IMPORTING', 'IMPORTED', 'FAILED');

  -- CreateEnum
  CREATE TYPE "ImportRowAction" AS ENUM ('CREATE', 'UPDATE');

  -- CreateTable
  CREATE TABLE "import_batches" (
      "id" UUID NOT NULL,
      "file_name" TEXT NOT NULL,
      "file_sha256" TEXT NOT NULL,
      "status" "ImportStatus" NOT NULL,
      "total_rows" INTEGER NOT NULL,
      "error_count" INTEGER NOT NULL DEFAULT 0,
      "new_count" INTEGER NOT NULL DEFAULT 0,
      "update_count" INTEGER NOT NULL DEFAULT 0,
      "imported_count" INTEGER NOT NULL DEFAULT 0,
      "uploaded_by_user_id" UUID NOT NULL,
      "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "finished_at" TIMESTAMPTZ(3),

      CONSTRAINT "import_batches_pkey" PRIMARY KEY ("id")
  );

  -- CreateTable
  CREATE TABLE "import_errors" (
      "id" UUID NOT NULL,
      "batch_id" UUID NOT NULL,
      "row_number" INTEGER NOT NULL,
      "column" TEXT,
      "code" TEXT NOT NULL,
      "message" TEXT NOT NULL,

      CONSTRAINT "import_errors_pkey" PRIMARY KEY ("id")
  );

  -- CreateTable
  CREATE TABLE "import_rows" (
      "id" UUID NOT NULL,
      "batch_id" UUID NOT NULL,
      "row_number" INTEGER NOT NULL,
      "action" "ImportRowAction" NOT NULL,
      "data" JSONB NOT NULL,

      CONSTRAINT "import_rows_pkey" PRIMARY KEY ("id")
  );

  -- CreateIndex
  CREATE INDEX "import_batches_created_at_idx" ON "import_batches"("created_at");

  -- CreateIndex
  CREATE INDEX "import_errors_batch_id_idx" ON "import_errors"("batch_id");

  -- CreateIndex
  CREATE INDEX "import_rows_batch_id_idx" ON "import_rows"("batch_id");

  -- AddForeignKey
  ALTER TABLE "import_errors" ADD CONSTRAINT "import_errors_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

  -- AddForeignKey
  ALTER TABLE "import_rows" ADD CONSTRAINT "import_rows_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
END $migration$;
