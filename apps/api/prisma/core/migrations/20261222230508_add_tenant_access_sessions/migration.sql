-- CreateTable
CREATE TABLE "tenant_access_sessions" (
    "id" UUID NOT NULL,
    "super_admin_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "closed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_access_sessions_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "tenant_access_sessions" ADD CONSTRAINT "tenant_access_sessions_super_admin_id_fkey" FOREIGN KEY ("super_admin_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tenant_access_sessions" ADD CONSTRAINT "tenant_access_sessions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Índice único parcial escrito a mano (Prisma no sabe declararlo): un superadmin
-- solo puede tener una sesión sin cerrar a la vez.
CREATE UNIQUE INDEX "tenant_access_sessions_super_admin_id_open_key"
    ON "tenant_access_sessions" ("super_admin_id")
    WHERE "closed_at" IS NULL;
