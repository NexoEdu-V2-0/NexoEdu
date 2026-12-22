/**
 * Datos demo (HU-09): dos colegios ficticios con estudiantes, consentimientos y campañas.
 *
 * Uso: `pnpm --filter api db:seed:demo` (después de `db:migrate:core` y `db:seed`).
 *
 * Borra y vuelve a crear solo lo de `demo-*`, así que se puede repetir. No envía ni
 * encola correos (no gasta el cupo de Brevo): por eso no usa ProvisioningService,
 * solo sus pasos de base de datos. DEMO_SEED_PASSWORD es opcional y nunca se imprime.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { loadDemoSeedConfig } from '../../../src/config/env';
import { findPasswordPolicyError } from '../../../src/core/auth/password-policy';
import { PasswordHasher } from '../../../src/core/auth/password-hasher';
import type { CorePrismaService } from '../../../src/core/prisma/core-prisma.service';
import { bogotaToday } from '../../../src/modules/campaigns/eligibility.rules';
import { createMetricsRunner } from '../../../src/modules/indicators/create-metrics-runner';
import { PrismaClient } from '../../../src/generated/core/client';
import { TenantMigrationRepository } from '../../../src/tenant-platform/migrations/tenant-migration.repository';
import { summarizeMigrationError } from '../../../src/tenant-platform/migrations/tenant-migration.rules';
import { TenantMigrator } from '../../../src/tenant-platform/migrations/tenant-migrator';
import { ProvisioningRepository } from '../../../src/tenant-platform/provisioning/provisioning.repository';
import { TenantPrismaFactory } from '../../../src/tenant-platform/tenant-prisma.factory';
import { generateDemoData, type DemoData } from './demo-data.rules';
import * as repository from './demo-seed.repository';

/** Conteos para confirmar qué quedó, sin datos de personas. */
function summarize({ schools }: DemoData) {
  const students = schools.flatMap((school) => school.students);
  return {
    colegios: schools.length,
    estudiantes: students.length,
    egresados: students.filter((student) => student.status === 'ALUMNI').length,
    // Las institucionales de cada colegio más la distrital.
    campañas: schools.reduce((total, school) => total + school.campaigns.length, 1),
    inscripciones: schools.reduce(
      (total, school) => total + school.enrollments.length + school.graduatesEnrollments.length,
      0,
    ),
    consentimientos: schools.reduce((total, school) => total + school.consents.length, 0),
  };
}

async function main(): Promise<void> {
  const { url, password } = loadDemoSeedConfig();
  // Se revisa antes de borrar nada.
  const problem = password === null ? null : findPasswordPolicyError(password);
  if (problem) throw new Error(`DEMO_SEED_PASSWORD no sirve. ${problem}`);
  // Un solo hash para todas las cuentas: Argon2id es lento a propósito.
  const passwordHash = password === null ? null : await new PasswordHasher().hash(password);

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  const tenants = new TenantPrismaFactory({ databaseUrl: url, poolMax: 2, clientCacheSize: 2 });
  try {
    const data = generateDemoData(await repository.readCatalogs(db), new Date());
    // El repositorio de provisioning solo usa las tablas del cliente, no nada de Nest.
    const provisioning = new ProvisioningRepository(db as CorePrismaService, url);
    const migrator = new TenantMigrator(new TenantMigrationRepository(db), url);

    await repository.deleteDemoData(db);
    for (const school of data.schools) {
      await repository.createTenant(db, school);
      await provisioning.createSchema(school.schemaName);
      const report = await migrator.migrateSchema(school.schemaName);
      if (report.result === 'FAILED') throw new Error(report.error ?? 'La migración falló');
      await provisioning.grantRuntimeAccess(school.schemaName);
      await repository.insertAccounts(db, school, passwordHash);
      await repository.insertSchoolData(tenants.forSchema(school.schemaName), school);
      await provisioning.markActive(school.id);
    }
    await repository.createDistrictCampaign(db, data);

    // Deja los tableros con los números de hoy, igual que `metrics:run`.
    const metrics = await createMetricsRunner(db as CorePrismaService, tenants).runForDate(
      bogotaToday(new Date()),
      'all',
    );
    if (!metrics.districtOk || metrics.schools.some((school) => !school.ok)) {
      console.error('Faltaron métricas: corre `pnpm --filter api metrics:run`.');
      process.exitCode = 1;
    }
    console.log('Datos demo cargados:', summarize(data));
    if (passwordHash === null) {
      console.log('Sin DEMO_SEED_PASSWORD: las cuentas quedaron en PENDING_ACTIVATION.');
    }
  } finally {
    await tenants.onModuleDestroy();
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Sin la URL de conexión: el error puede repetirla con la contraseña.
  console.error('El seed demo falló:', summarizeMigrationError(error));
  process.exit(1);
});
