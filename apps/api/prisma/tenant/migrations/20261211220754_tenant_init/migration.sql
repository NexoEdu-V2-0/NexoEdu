-- Migración inicial de cada colegio (HU-08). Crea la tabla students de
-- contratos.md §3.3 y sus enums.
-- Ojo: no lleva nombre de schema a propósito. El schema lo pone quien la aplica
-- (`DIRECT_URL?schema=tenant_<hex>`), así la misma migración sirve para todos.

-- CreateEnum
CREATE TYPE "StudentStatus" AS ENUM ('ACTIVE', 'ALUMNI', 'INACTIVE');

-- CreateEnum
CREATE TYPE "OccupationStatus" AS ENUM ('STUDYING', 'WORKING', 'BOTH', 'NEITHER');

-- CreateTable
CREATE TABLE "students" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "document_type_code" TEXT NOT NULL,
    "document_number" TEXT NOT NULL,
    "first_names" TEXT NOT NULL,
    "last_names" TEXT NOT NULL,
    "birth_date" DATE NOT NULL,
    "gender_code" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "address" TEXT,
    "locality_id" SMALLINT NOT NULL,
    "neighborhood_id" SMALLINT NOT NULL,
    "grade_code" TEXT NOT NULL,
    "group_name" TEXT,
    "status" "StudentStatus" NOT NULL DEFAULT 'ACTIVE',
    "ready_to_graduate" BOOLEAN NOT NULL DEFAULT false,
    "graduated_at" TIMESTAMPTZ(3),
    "occupation_status" "OccupationStatus",
    "occupation_place" TEXT,
    "occupation_since" DATE,
    "data_updated_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "students_user_id_key" ON "students"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "students_document_number_key" ON "students"("document_number");
