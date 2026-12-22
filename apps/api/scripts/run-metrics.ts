/**
 * Calcula a mano las métricas de hoy (HU-53): `pnpm --filter api metrics:run`.
 *
 * Calcula todos los colegios activos y el distrito, aunque ya tengan el día, y
 * sale con código 1 si algo falló. Usa el mismo MetricsRunner que la API.
 */
import 'dotenv/config';
import { CorePrismaService } from '../src/core/prisma/core-prisma.service';
import { bogotaToday } from '../src/modules/campaigns/eligibility.rules';
import { createMetricsRunner } from '../src/modules/indicators/create-metrics-runner';
import { describeMetricsError } from '../src/modules/indicators/metrics.rules';
import { TenantPrismaFactory } from '../src/tenant-platform/tenant-prisma.factory';

async function main(): Promise<void> {
  const core = new CorePrismaService();
  const tenants = new TenantPrismaFactory();
  try {
    const report = await createMetricsRunner(core, tenants).runForDate(
      bogotaToday(new Date()),
      'all',
    );
    console.log(`Métricas del ${report.metricDate}`);
    console.table(
      report.schools.map((school) => ({
        colegio: school.name,
        resultado: school.ok ? 'OK' : school.error,
      })),
    );
    console.log(`Distrito: ${report.districtOk ? 'OK' : 'falló'}`);
    if (!report.districtOk || report.schools.some((school) => !school.ok)) process.exitCode = 1;
  } finally {
    await tenants.onModuleDestroy();
    await core.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Sin el mensaje: puede traer la URL de conexión con la contraseña.
  console.error('No se pudieron calcular las métricas:', describeMetricsError(error));
  process.exitCode = 1;
});
