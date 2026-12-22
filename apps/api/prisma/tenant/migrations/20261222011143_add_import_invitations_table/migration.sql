DO $migration$ BEGIN
  -- CreateEnum
  CREATE TYPE "ImportInvitationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'SKIPPED');

  -- CreateTable
  CREATE TABLE "import_invitations" (
      "id" UUID NOT NULL DEFAULT gen_random_uuid(),
      "batch_id" UUID NOT NULL,
      "user_id" UUID NOT NULL,
      "status" "ImportInvitationStatus" NOT NULL,
      "attempts" INTEGER NOT NULL DEFAULT 1,
      "sent_at" TIMESTAMPTZ(3),
      "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMPTZ(3) NOT NULL,

      CONSTRAINT "import_invitations_pkey" PRIMARY KEY ("id")
  );

  -- CreateIndex
  CREATE UNIQUE INDEX "import_invitations_batch_id_user_id_key" ON "import_invitations"("batch_id", "user_id");

  -- AddForeignKey
  ALTER TABLE "import_invitations" ADD CONSTRAINT "import_invitations_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
END $migration$;
