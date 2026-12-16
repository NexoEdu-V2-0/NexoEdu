-- CreateEnum
CREATE TYPE "CampaignOrigin" AS ENUM ('DISTRICT', 'INSTITUTIONAL');

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'ACTIVE', 'CLOSED');

-- CreateEnum
CREATE TYPE "CampaignScope" AS ENUM ('ALL', 'LOCALITIES', 'TENANTS');

-- CreateEnum
CREATE TYPE "StudentStatus" AS ENUM ('ACTIVE', 'ALUMNI', 'INACTIVE');

-- CreateTable
CREATE TABLE "district_campaigns" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "status" "CampaignStatus" NOT NULL,
    "scope" "CampaignScope" NOT NULL,
    "scope_locality_ids" SMALLINT[] DEFAULT ARRAY[]::SMALLINT[],
    "scope_tenant_ids" UUID[] DEFAULT ARRAY[]::UUID[],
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
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "district_campaigns_pkey" PRIMARY KEY ("id")
);
