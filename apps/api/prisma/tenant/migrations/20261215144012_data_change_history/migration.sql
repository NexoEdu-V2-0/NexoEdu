DO $migration$ BEGIN
  -- CreateEnum
  CREATE TYPE "ChangeSource" AS ENUM ('ADMIN_EDIT', 'STUDENT_PROFILE', 'STUDENT_CAMPAIGN', 'IMPORT');

  -- CreateTable
  CREATE TABLE "data_change_history" (
      "id" UUID NOT NULL,
      "student_id" UUID NOT NULL,
      "field" TEXT NOT NULL,
      "old_value" TEXT,
      "new_value" TEXT,
      "changed_by_user_id" UUID,
      "source" "ChangeSource" NOT NULL,
      "changed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

      CONSTRAINT "data_change_history_pkey" PRIMARY KEY ("id")
  );

  -- CreateIndex
  CREATE INDEX "data_change_history_student_id_changed_at_idx" ON "data_change_history"("student_id", "changed_at");

  -- AddForeignKey
  ALTER TABLE "data_change_history" ADD CONSTRAINT "data_change_history_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
END $migration$;
