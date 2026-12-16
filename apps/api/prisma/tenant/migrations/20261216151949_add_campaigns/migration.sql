DO $migration$ BEGIN
  -- CreateEnum
  CREATE TYPE "CampaignOrigin" AS ENUM ('DISTRICT', 'INSTITUTIONAL');

  -- CreateEnum
  CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'ACTIVE', 'CLOSED');

  -- CreateEnum
  CREATE TYPE "EnrollmentStatus" AS ENUM ('ENROLLED', 'UPDATED');

  -- CreateTable
  CREATE TABLE "campaigns" (
      "id" UUID NOT NULL,
      "title" TEXT NOT NULL,
      "description" TEXT NOT NULL,
      "starts_at" TIMESTAMPTZ(3) NOT NULL,
      "ends_at" TIMESTAMPTZ(3),
      "status" "CampaignStatus" NOT NULL,
      "is_system_campaign" BOOLEAN NOT NULL DEFAULT false,
      "system_key" TEXT,
      "criteria_grades" TEXT[] DEFAULT ARRAY[]::TEXT[],
      "criteria_statuses" "StudentStatus"[] DEFAULT ARRAY[]::"StudentStatus"[],
      "criteria_locality_ids" SMALLINT[] DEFAULT ARRAY[]::SMALLINT[],
      "criteria_neighborhood_ids" SMALLINT[] DEFAULT ARRAY[]::SMALLINT[],
      "criteria_min_age" SMALLINT,
      "criteria_max_age" SMALLINT,
      "criteria_ready_to_graduate" BOOLEAN,
      "fields_to_update" TEXT[],
      "email_message" TEXT NOT NULL,
      "image_key" TEXT,
      "created_by_user_id" UUID,
      "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMPTZ(3) NOT NULL,

      CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
  );

  -- CreateTable
  CREATE TABLE "campaign_enrollments" (
      "id" UUID NOT NULL,
      "student_id" UUID NOT NULL,
      "campaign_origin" "CampaignOrigin" NOT NULL,
      "campaign_id" UUID NOT NULL,
      "status" "EnrollmentStatus" NOT NULL,
      "enrolled_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMPTZ(3) NOT NULL,

      CONSTRAINT "campaign_enrollments_pkey" PRIMARY KEY ("id")
  );

  -- CreateIndex
  CREATE UNIQUE INDEX "campaign_enrollments_student_id_campaign_origin_campaign_id_key" ON "campaign_enrollments"("student_id", "campaign_origin", "campaign_id");

  -- AddForeignKey
  ALTER TABLE "campaign_enrollments" ADD CONSTRAINT "campaign_enrollments_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

  COMMENT ON COLUMN "campaigns"."is_system_campaign" IS
    'Graduados la crea la migración y no cuenta para el tope de campañas. Solo se editan title, description y email_message.';

  -- Solo Graduados puede quedar sin autor ni fecha de cierre.
  ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_system_fields_check" CHECK (
    ("is_system_campaign" AND "system_key" IS NOT DISTINCT FROM 'GRADUATES'
        AND "ends_at" IS NULL AND "created_by_user_id" IS NULL)
    OR (NOT "is_system_campaign" AND "system_key" IS NULL
        AND "ends_at" IS NOT NULL AND "created_by_user_id" IS NOT NULL)
  );

  CREATE UNIQUE INDEX "campaigns_system_key_key" ON "campaigns" ("system_key")
    WHERE "system_key" IS NOT NULL;

  -- Apoya el conteo del tope institucional por fecha de cierre (contratos.md §3.4).
  CREATE INDEX "campaigns_open_ends_at_idx" ON "campaigns" ("ends_at")
    WHERE "status" IN ('DRAFT', 'ACTIVE') AND "is_system_campaign" = false;

  -- El runner y el provisioning aplican la misma migración, también en colegios nuevos.
  INSERT INTO "campaigns" (
    "id", "title", "description", "starts_at", "status", "is_system_campaign", "system_key",
    "criteria_grades", "criteria_statuses", "criteria_ready_to_graduate", "fields_to_update",
    "email_message", "updated_at"
  ) VALUES (
    gen_random_uuid(), 'Graduados', 'Actualiza tus datos antes de graduarte.',
    CURRENT_TIMESTAMP, 'ACTIVE', true, 'GRADUATES',
    ARRAY['11'], ARRAY['ACTIVE']::"StudentStatus"[], true,
    ARRAY['email', 'phone', 'address', 'localityId', 'neighborhoodId'],
    'Gracias por actualizar tus datos antes de graduarte.', CURRENT_TIMESTAMP
  ) ON CONFLICT ("system_key") WHERE "system_key" IS NOT NULL DO NOTHING;
END $migration$;
