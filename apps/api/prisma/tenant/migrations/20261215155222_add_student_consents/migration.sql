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
  VALUES ('base-2026-12', $policy$Política de tratamiento de datos personales (texto base, pendiente de revisión del colegio)

El colegio es el responsable del tratamiento de los datos personales de sus estudiantes, de acuerdo con la Ley 1581 de 2012 y sus normas reglamentarias.

Usamos tus datos de identificación, contacto, residencia y trayectoria escolar para mantener actualizado tu registro, invitarte a las campañas del colegio y de la Secretaría de Educación de Barranquilla y producir estadísticas. La Secretaría solo recibe cifras agregadas, nunca datos de una persona en particular.

Si eres menor de edad, la autorización la da tu madre, padre o acudiente.

Tienes derecho a conocer, actualizar y rectificar tus datos, pedir prueba de esta autorización, saber cómo se usan, revocarla o pedir que se supriman cuando no haya un deber legal de conservarlos, y presentar quejas ante la Superintendencia de Industria y Comercio. Para ejercerlos, comunícate con la secretaría del colegio.

Este es un texto base. El colegio publicará su propia política y te pediremos aceptarla de nuevo.$policy$, true)
  ON CONFLICT DO NOTHING;
END $migration$;
