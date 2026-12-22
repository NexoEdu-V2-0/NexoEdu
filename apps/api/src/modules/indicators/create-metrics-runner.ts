import type { CorePrismaService } from '../../core/prisma/core-prisma.service';
import type { TenantPrismaFactory } from '../../tenant-platform/tenant-prisma.factory';
import { EligibilityRepository } from '../campaigns/eligibility.repository';
import { EligibilityService } from '../campaigns/eligibility.service';
import { MetricsRunner } from './metrics-runner.service';
import { MetricsRepository } from './metrics.repository';

/**
 * Arma el MetricsRunner sin levantar Nest, para `metrics:run` y el seed demo:
 * así no necesitan Redis, correo ni almacenamiento.
 * @param core Cliente de `public`.
 * @param tenants Clientes de los colegios.
 * @returns el mismo runner que usa la API.
 */
export function createMetricsRunner(
  core: CorePrismaService,
  tenants: TenantPrismaFactory,
): MetricsRunner {
  const eligibility = new EligibilityService(new EligibilityRepository(tenants));
  return new MetricsRunner(new MetricsRepository(core), tenants, eligibility);
}
