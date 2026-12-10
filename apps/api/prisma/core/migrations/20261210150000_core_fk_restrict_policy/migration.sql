-- Aplicar la política general de claves foráneas:
-- ON DELETE RESTRICT y ON UPDATE RESTRICT. CASCADE requiere un ADR aprobado.
--
-- Antes de agregar las restricciones de student_profiles, comprobar si existen
-- referencias huérfanas. No se eliminan ni modifican filas.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "student_profiles" sp
    LEFT JOIN "users" u ON u."id" = sp."user_id"
    WHERE u."id" IS NULL
  ) THEN
    RAISE EXCEPTION 'No se puede agregar la FK student_profiles.user_id: existen valores huérfanos';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "student_profiles" sp
    LEFT JOIN "tenants" t ON t."id" = sp."tenant_id"
    WHERE t."id" IS NULL
  ) THEN
    RAISE EXCEPTION 'No se puede agregar la FK student_profiles.tenant_id: existen valores huérfanos';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "student_profiles" sp
    LEFT JOIN "document_types" dt ON dt."code" = sp."document_type_code"
    WHERE dt."code" IS NULL
  ) THEN
    RAISE EXCEPTION 'No se puede agregar la FK student_profiles.document_type_code: existen códigos de tipo de documento desconocidos';
  END IF;
END $$;

-- Recrear las claves foráneas existentes de Core con RESTRICT en ambas acciones.
ALTER TABLE "tenants" DROP CONSTRAINT IF EXISTS "tenants_neighborhood_id_fkey";
ALTER TABLE "tenant_memberships" DROP CONSTRAINT IF EXISTS "tenant_memberships_user_id_fkey";
ALTER TABLE "tenant_memberships" DROP CONSTRAINT IF EXISTS "tenant_memberships_tenant_id_fkey";
ALTER TABLE "refresh_tokens" DROP CONSTRAINT IF EXISTS "refresh_tokens_user_id_fkey";
ALTER TABLE "one_time_tokens" DROP CONSTRAINT IF EXISTS "one_time_tokens_user_id_fkey";
ALTER TABLE "tenant_migration_runs" DROP CONSTRAINT IF EXISTS "tenant_migration_runs_tenant_id_fkey";
ALTER TABLE "neighborhoods" DROP CONSTRAINT IF EXISTS "neighborhoods_locality_id_fkey";

ALTER TABLE "tenants"
  ADD CONSTRAINT "tenants_neighborhood_id_fkey"
  FOREIGN KEY ("neighborhood_id") REFERENCES "neighborhoods"("id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "tenant_memberships"
  ADD CONSTRAINT "tenant_memberships_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "tenant_memberships"
  ADD CONSTRAINT "tenant_memberships_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "refresh_tokens"
  ADD CONSTRAINT "refresh_tokens_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "one_time_tokens"
  ADD CONSTRAINT "one_time_tokens_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "tenant_migration_runs"
  ADD CONSTRAINT "tenant_migration_runs_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "neighborhoods"
  ADD CONSTRAINT "neighborhoods_locality_id_fkey"
  FOREIGN KEY ("locality_id") REFERENCES "localities"("id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Eliminar la localidad redundante del colegio; se obtiene mediante neighborhoods.locality_id.
ALTER TABLE "tenants" DROP COLUMN "locality_id";

-- student_profiles solo apunta a tablas de Core. student_id sigue siendo una
-- referencia lógica entre schemas hacia tenant.students y no tiene FK física.
ALTER TABLE "student_profiles"
  ADD CONSTRAINT "student_profiles_document_type_code_fkey"
  FOREIGN KEY ("document_type_code") REFERENCES "document_types"("code")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "student_profiles"
  ADD CONSTRAINT "student_profiles_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "student_profiles"
  ADD CONSTRAINT "student_profiles_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Relación autorreferenciada de rotación: un token puede tener como máximo un sucesor.
CREATE UNIQUE INDEX "refresh_tokens_replaced_by_id_key" ON "refresh_tokens"("replaced_by_id");

ALTER TABLE "refresh_tokens"
  ADD CONSTRAINT "refresh_tokens_replaced_by_id_fkey"
  FOREIGN KEY ("replaced_by_id") REFERENCES "refresh_tokens"("id")
  ON DELETE SET NULL ON UPDATE RESTRICT;
