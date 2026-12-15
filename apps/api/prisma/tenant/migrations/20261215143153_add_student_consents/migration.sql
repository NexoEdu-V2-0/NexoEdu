DO $migration$ BEGIN
  -- CreateEnum
  CREATE TYPE "ConsentGivenBy" AS ENUM ('STUDENT', 'GUARDIAN');

  -- CreateTable
  CREATE TABLE "consent_policies" (
      "version" VARCHAR NOT NULL,
      "content" TEXT NOT NULL,
      "published_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "published_by_user_id" UUID,
      "is_current" BOOLEAN NOT NULL,

      CONSTRAINT "consent_policies_pkey" PRIMARY KEY ("version")
  );

  -- CreateTable
  CREATE TABLE "consent_records" (
      "id" UUID NOT NULL,
      "student_id" UUID NOT NULL,
      "user_id" UUID NOT NULL,
      "policy_version" VARCHAR NOT NULL,
      "given_by" "ConsentGivenBy" NOT NULL,
      "guardian_full_name" TEXT,
      "guardian_document_type" TEXT,
      "guardian_document_number" TEXT,
      "guardian_relationship" TEXT,
      "ip" INET,
      "user_agent" TEXT,
      "accepted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

      CONSTRAINT "consent_records_pkey" PRIMARY KEY ("id")
  );

  -- CreateIndex
  CREATE INDEX "consent_records_student_id_user_id_policy_version_idx" ON "consent_records"("student_id", "user_id", "policy_version");

  -- AddForeignKey
  ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

  -- AddForeignKey
  ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_policy_version_fkey" FOREIGN KEY ("policy_version") REFERENCES "consent_policies"("version") ON DELETE RESTRICT ON UPDATE CASCADE;
  CREATE UNIQUE INDEX "consent_policies_current_key" ON "consent_policies" ("is_current") WHERE "is_current";

  INSERT INTO "consent_policies" ("version", "content", "is_current")
  VALUES ('base-2026-12', $policy$Pendiente de revisión del colegio

Al seleccionar «Acepto», autorizo a mi colegio a recopilar, consultar, almacenar y actualizar en NexoEdu mis datos de identificación, contacto y trayectoria académica para mantener mi registro como estudiante o egresado, gestionar campañas de actualización y elaborar indicadores educativos agregados.

Si doy la autorización como representante legal de un estudiante menor de edad, autorizo el tratamiento de sus datos para esas mismas finalidades y el uso de mis datos de identificación y parentesco para dejar constancia de quién dio la autorización.

Puedo consultar, actualizar y corregir los datos, solicitar prueba de esta autorización y pedir su revocación o la supresión de los datos cuando corresponda, a través del canal oficial de atención del colegio.$policy$, true)
  ON CONFLICT DO NOTHING;
END $migration$;
