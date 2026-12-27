DO $migration$ BEGIN
  -- CreateEnum
  CREATE TYPE "ExitRequestKind" AS ENUM ('TRANSFER', 'WITHDRAWAL');

  -- CreateEnum
  CREATE TYPE "ExitRequestedBy" AS ENUM ('STUDENT', 'ADMIN');

  -- CreateEnum
  CREATE TYPE "ExitRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED');

  -- AlterTable
  ALTER TABLE "students" ADD COLUMN     "withdrawn_at" TIMESTAMPTZ(3);

  -- CreateTable
  CREATE TABLE "exit_requests" (
      "id" UUID NOT NULL,
      "student_id" UUID NOT NULL,
      "kind" "ExitRequestKind" NOT NULL,
      "requested_by" "ExitRequestedBy" NOT NULL,
      "status" "ExitRequestStatus" NOT NULL DEFAULT 'PENDING',
      "reason" TEXT NOT NULL,
      "guardian_full_name" TEXT,
      "guardian_document_type" TEXT,
      "guardian_document_number" TEXT,
      "guardian_relationship" TEXT,
      "decision_note" TEXT,
      "closed_by_user_id" UUID,
      "closed_at" TIMESTAMPTZ(3),
      "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

      CONSTRAINT "exit_requests_pkey" PRIMARY KEY ("id")
  );

  -- CreateIndex
  CREATE INDEX "exit_requests_student_id_created_at_idx" ON "exit_requests"("student_id", "created_at");

  -- CreateIndex
  CREATE INDEX "exit_requests_status_created_at_idx" ON "exit_requests"("status", "created_at");

  -- Una sola petición pendiente por estudiante. Va a mano porque Prisma no sabe
  -- declarar índices únicos parciales en el schema.
  CREATE UNIQUE INDEX "exit_requests_student_id_pending_key" ON "exit_requests"("student_id") WHERE "status" = 'PENDING';

  -- AddForeignKey
  ALTER TABLE "exit_requests" ADD CONSTRAINT "exit_requests_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
END $migration$;
