/**
 * Semilla de catálogos del schema `public`: tipos de documento, géneros,
 * grados, localidades y barrios de Barranquilla.
 *
 * Uso: `pnpm --filter api db:seed` (después de `db:migrate:core`).
 *
 * Se puede correr las veces que quieras: cada fila se guarda con `upsert` por su
 * clave (code o id), así que la segunda vez solo actualiza nombres y no duplica nada.
 * Los datos salen de los JSON de ./data (ver su README): aquí no hay datos de personas.
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/core/client';
import { loadSeedConfig } from '../../src/config/env';
import { normalizeEmail } from '../../src/common/utils/normalize-email';
import { PasswordHasher } from '../../src/core/auth/password-hasher';

interface CodeNameRow {
  code: string;
  name: string;
}

interface GradeRow extends CodeNameRow {
  sort_order: number;
}

interface LocalityRow extends CodeNameRow {
  id: number;
}

interface NeighborhoodRow extends LocalityRow {
  locality_id: number;
}

/** Lee uno de los JSON de ./data. */
function readData<T>(fileName: string): T[] {
  const raw = readFileSync(join(__dirname, 'data', fileName), 'utf8');
  return JSON.parse(raw) as T[];
}

async function main(): Promise<void> {
  // La semilla corre como las migraciones (en el CI de despliegue o a mano),
  // no dentro de la API. Por eso usa DIRECT_URL, igual que prisma.core.config.ts.
  const { url, superadmin } = loadSeedConfig();
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

  try {
    const documentTypes = readData<CodeNameRow>('document-types.json');
    const genders = readData<CodeNameRow>('genders.json');
    const grades = readData<GradeRow>('grades.json');
    const localities = readData<LocalityRow>('localities.json');
    const neighborhoods = readData<NeighborhoodRow>('neighborhoods.json');

    // Todo en una transacción: si un barrio falla, no queda el catálogo a medias.
    await prisma.$transaction(
      async (tx) => {
        for (const { code, name } of documentTypes) {
          await tx.documentType.upsert({
            where: { code },
            create: { code, name },
            update: { name },
          });
        }
        for (const { code, name } of genders) {
          await tx.gender.upsert({ where: { code }, create: { code, name }, update: { name } });
        }
        for (const { code, name, sort_order: sortOrder } of grades) {
          await tx.grade.upsert({
            where: { code },
            create: { code, name, sortOrder },
            update: { name, sortOrder },
          });
        }
        // Las localidades van antes que los barrios porque cada barrio apunta a una.
        for (const { id, code, name } of localities) {
          await tx.locality.upsert({
            where: { id },
            create: { id, code, name },
            update: { code, name },
          });
        }
        for (const { id, code, name, locality_id: localityId } of neighborhoods) {
          await tx.neighborhood.upsert({
            where: { id },
            create: { id, code, name, localityId },
            update: { code, name, localityId },
          });
        }
      },
      {
        // Son ~200 upserts uno tras otro. Contra Supabase cada uno es un viaje por
        // la red, así que los 5 s por defecto de Prisma se quedan cortos.
        timeout: 60_000,
      },
    );

    if (superadmin) {
      const email = normalizeEmail(superadmin.email);
      const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
      if (!existing) {
        const { password } = superadmin;
        const passwordHash = await new PasswordHasher().hash(password);
        // skipDuplicates cubre dos ejecuciones simultáneas sin cambiar una cuenta existente.
        await prisma.user.createMany({
          data: {
            email,
            passwordHash,
            status: 'ACTIVE',
            isSuperAdmin: true,
            passwordChangedAt: new Date(),
          },
          skipDuplicates: true,
        });
      }
    }

    // Los conteos se leen de la base (no de los JSON) para confirmar que quedó todo.
    const counts = {
      documentTypes: await prisma.documentType.count(),
      genders: await prisma.gender.count(),
      grades: await prisma.grade.count(),
      localities: await prisma.locality.count(),
      neighborhoods: await prisma.neighborhood.count(),
    };
    console.log('Catálogos cargados:', counts);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('La semilla falló:', error);
  process.exit(1);
});
