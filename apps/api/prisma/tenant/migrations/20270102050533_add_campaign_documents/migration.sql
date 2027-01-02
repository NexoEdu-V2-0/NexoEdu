DO $migration$ BEGIN
  -- CreateEnum
  CREATE TYPE "CampaignDocumentStatus" AS ENUM ('IN_REVIEW', 'APPROVED', 'RETURNED');

  -- AlterTable
  ALTER TABLE "campaigns" ADD COLUMN     "document" JSONB;

  -- CreateTable
  CREATE TABLE "campaign_document_submissions" (
      "id" UUID NOT NULL,
      "campaign_id" UUID NOT NULL,
      "student_id" UUID NOT NULL,
      "file_key" TEXT,
      "status" "CampaignDocumentStatus" NOT NULL DEFAULT 'IN_REVIEW',
      "return_reason" TEXT,
      "submitted_at" TIMESTAMPTZ(3) NOT NULL,
      "reviewed_at" TIMESTAMPTZ(3),
      "reviewed_by_user_id" UUID,

      CONSTRAINT "campaign_document_submissions_pkey" PRIMARY KEY ("id")
  );

  -- CreateIndex
  CREATE INDEX "campaign_document_submissions_student_id_idx" ON "campaign_document_submissions"("student_id");

  -- CreateIndex
  CREATE UNIQUE INDEX "campaign_document_submissions_campaign_id_student_id_key" ON "campaign_document_submissions"("campaign_id", "student_id");

  -- AddForeignKey
  ALTER TABLE "campaign_document_submissions" ADD CONSTRAINT "campaign_document_submissions_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

  -- AddForeignKey
  ALTER TABLE "campaign_document_submissions" ADD CONSTRAINT "campaign_document_submissions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
END $migration$;
