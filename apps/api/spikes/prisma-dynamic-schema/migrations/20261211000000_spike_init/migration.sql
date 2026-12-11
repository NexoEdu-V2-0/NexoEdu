-- Migración del spike. Sin nombre de schema a propósito: el schema lo pone
-- quien la aplica (la URL con ?schema= o el plan B con search_path).
-- Nota: `prisma migrate diff` agregó un `CREATE SCHEMA IF NOT EXISTS "public"`
-- que aquí se quitó, porque en un tenant crearía o tocaría public.

-- CreateTable
CREATE TABLE "students" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);
