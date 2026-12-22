import { tenantSql } from '../../src/tenant-platform/tenant-sql';
import type { TestApp } from './app';

/**
 * Espera a que el provisioning de un colegio termine (el alta responde 202
 * antes de que el schema esté listo).
 * @returns el colegio ya en ACTIVE o ERROR.
 * @throws Error si no terminó en 30 s.
 */
export async function waitUntilProvisioned(ctx: TestApp, tenantId: string) {
  for (let i = 0; i < 300; i++) {
    const tenant = await ctx.db.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    if (tenant.status !== 'PROVISIONING') return tenant;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`El colegio ${tenantId} no terminó de prepararse a tiempo`);
}

/**
 * Borra lo que una suite creó: colegios (con su schema y sus estudiantes),
 * sus admins y los usuarios sueltos que se indiquen (por ejemplo, el superadmin).
 *
 * La auditoría no se toca: solo se agregan filas y nunca se borran (Ley 1581),
 * y como no tiene FK no estorba.
 * @param tenantIds colegios a borrar.
 * @param extraUserIds usuarios sin colegio a borrar.
 */
export async function cleanUp(ctx: TestApp, tenantIds: string[], extraUserIds: string[] = []) {
  const { db } = ctx;
  for (const id of tenantIds) await waitUntilProvisioned(ctx, id).catch(() => undefined);
  const tenants = await db.tenant.findMany({ where: { id: { in: tenantIds } } });
  const memberships = await db.tenantMembership.findMany({
    where: { tenantId: { in: tenantIds } },
  });
  const userIds = [...memberships.map((m) => m.userId), ...extraUserIds];

  // Las notificaciones apuntan al usuario y al colegio con FK: van antes que ellos.
  await db.notification.deleteMany({
    where: { OR: [{ userId: { in: userIds } }, { tenantId: { in: tenantIds } }] },
  });
  await db.tenantAccessSession.deleteMany({
    where: { OR: [{ superAdminId: { in: userIds } }, { tenantId: { in: tenantIds } }] },
  });
  await db.oneTimeToken.deleteMany({ where: { userId: { in: userIds } } });
  await db.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
  await db.studentProfile.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await db.tenantMembership.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await db.user.deleteMany({ where: { id: { in: userIds } } });
  await db.schoolMetricsWatermark.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await db.schoolMetricDaily.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await db.tenantMigrationRun.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await db.tenant.deleteMany({ where: { id: { in: tenantIds } } });
  for (const tenant of tenants) {
    await db.$executeRaw`DROP SCHEMA IF EXISTS ${tenantSql(tenant.schemaName)} CASCADE`;
  }
}
