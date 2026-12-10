-- Enforce the project-wide FK policy:
-- ON DELETE RESTRICT and ON UPDATE RESTRICT. CASCADE requires an approved ADR.
--
-- Before adding the student_profiles constraints, fail with a clear message if
-- existing data contains orphan references. No rows are deleted or rewritten.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "student_profiles" sp
    LEFT JOIN "users" u ON u."id" = sp."user_id"
    WHERE u."id" IS NULL
  ) THEN
    RAISE EXCEPTION 'Cannot add student_profiles.user_id FK: orphan user_id values exist';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "student_profiles" sp
    LEFT JOIN "tenants" t ON t."id" = sp."tenant_id"
    WHERE t."id" IS NULL
  ) THEN
    RAISE EXCEPTION 'Cannot add student_profiles.tenant_id FK: orphan tenant_id values exist';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "student_profiles" sp
    LEFT JOIN "document_types" dt ON dt."code" = sp."document_type_code"
    WHERE dt."code" IS NULL
  ) THEN
    RAISE EXCEPTION 'Cannot add student_profiles.document_type_code FK: unknown document type codes exist';
  END IF;
END $$;

-- Recreate existing Core foreign keys with RESTRICT on both actions.
ALTER TABLE "tenants" DROP CONSTRAINT IF EXISTS "tenants_locality_id_fkey";
ALTER TABLE "tenants" DROP CONSTRAINT IF EXISTS "tenants_neighborhood_id_fkey";
ALTER TABLE "tenant_memberships" DROP CONSTRAINT IF EXISTS "tenant_memberships_user_id_fkey";
ALTER TABLE "tenant_memberships" DROP CONSTRAINT IF EXISTS "tenant_memberships_tenant_id_fkey";
ALTER TABLE "refresh_tokens" DROP CONSTRAINT IF EXISTS "refresh_tokens_user_id_fkey";
ALTER TABLE "one_time_tokens" DROP CONSTRAINT IF EXISTS "one_time_tokens_user_id_fkey";
ALTER TABLE "tenant_migration_runs" DROP CONSTRAINT IF EXISTS "tenant_migration_runs_tenant_id_fkey";
ALTER TABLE "neighborhoods" DROP CONSTRAINT IF EXISTS "neighborhoods_locality_id_fkey";

ALTER TABLE "tenants"
  ADD CONSTRAINT "tenants_locality_id_fkey"
  FOREIGN KEY ("locality_id") REFERENCES "localities"("id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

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

-- student_profiles points to Core tables only. student_id remains a logical
-- cross-schema reference to tenant.students and intentionally has no FK.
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
