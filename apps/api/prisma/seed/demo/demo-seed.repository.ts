/**
 * Acceso a la base del seed demo: leer catálogos, borrar lo demo anterior e insertar.
 * Solo consultas; las decisiones están en demo-data.rules.ts y demo-seed.ts.
 */
import type { PrismaClient } from '../../../src/generated/core/client';
import type { TenantPrismaClient } from '../../../src/tenant-platform/tenant-prisma.factory';
import { tenantSql } from '../../../src/tenant-platform/tenant-sql';
import {
  DEMO_DISTRICT_CAMPAIGN_ID,
  DEMO_EMAIL_DOMAIN,
  DEMO_SLUG_PREFIX,
  type DemoCatalogs,
  type DemoData,
  type DemoSchool,
  type DemoStudent,
} from './demo-data.rules';

/** Lee grados y barrios siempre en el mismo orden, para que la generación se repita. */
export async function readCatalogs(db: PrismaClient): Promise<DemoCatalogs> {
  const grades = await db.grade.findMany({ orderBy: { sortOrder: 'asc' } });
  const neighborhoods = await db.neighborhood.findMany({
    orderBy: { id: 'asc' },
    select: { id: true, localityId: true },
  });
  return { gradeCodes: grades.map((grade) => grade.code), neighborhoods };
}

/**
 * Borra los colegios `demo-*`, sus usuarios y la campaña distrital demo, en una
 * sola transacción. Las FK son RESTRICT, así que el orden importa.
 * `audit_logs` no se toca: es de solo-agregar y un trigger bloquea el borrado.
 */
export async function deleteDemoData(db: PrismaClient): Promise<void> {
  await db.$transaction(
    async (tx) => {
      const tenants = await tx.tenant.findMany({
        where: { slug: { startsWith: DEMO_SLUG_PREFIX } },
        select: { id: true, schemaName: true },
      });
      const tenantIds = tenants.map((tenant) => tenant.id);
      // Alguien pudo crear cuentas en un colegio demo desde la app, con otro correo.
      // Quien además tenga algo en un colegio real (un traslado) no se borra.
      const users = await tx.user.findMany({
        where: {
          OR: [
            { email: { endsWith: DEMO_EMAIL_DOMAIN } },
            { memberships: { some: { tenantId: { in: tenantIds } } } },
          ],
          isSuperAdmin: false,
          memberships: { every: { tenantId: { in: tenantIds } } },
        },
        select: { id: true },
      });
      const userIds = users.map((user) => user.id);
      const byUser = { userId: { in: userIds } };
      const byUserOrTenant = { OR: [byUser, { tenantId: { in: tenantIds } }] };

      // tenantSql valida el nombre antes de ponerlo en el SQL.
      for (const { schemaName } of tenants) {
        await tx.$executeRaw`DROP SCHEMA IF EXISTS ${tenantSql(schemaName)} CASCADE`;
      }
      await tx.notification.deleteMany({ where: byUserOrTenant });
      await tx.refreshToken.deleteMany({ where: byUser });
      await tx.oneTimeToken.deleteMany({ where: byUser });
      await tx.studentProfile.deleteMany({ where: byUserOrTenant });
      await tx.tenantMembership.deleteMany({ where: byUserOrTenant });
      // Las métricas apuntan al colegio con FK RESTRICT: van antes que él.
      await tx.schoolMetricsWatermark.deleteMany({ where: { tenantId: { in: tenantIds } } });
      await tx.schoolMetricDaily.deleteMany({ where: { tenantId: { in: tenantIds } } });
      await tx.tenantMigrationRun.deleteMany({ where: { tenantId: { in: tenantIds } } });
      await tx.user.deleteMany({ where: { id: { in: userIds } } });
      await tx.tenant.deleteMany({ where: { id: { in: tenantIds } } });
      await tx.districtCampaign.deleteMany({ where: { id: DEMO_DISTRICT_CAMPAIGN_ID } });
    },
    { timeout: 60_000 },
  );
}

/** Crea el colegio en PROVISIONING, todavía sin schema. */
export async function createTenant(db: PrismaClient, school: DemoSchool): Promise<void> {
  const { id, name, slug, daneCode, schemaName, neighborhoodId } = school;
  await db.tenant.create({
    data: { id, name, slug, daneCode, schemaName, neighborhoodId },
  });
}

/**
 * Guarda en `public` las cuentas, membresías y documentos de un colegio.
 * @param passwordHash null deja las cuentas en PENDING_ACTIVATION.
 */
export async function insertAccounts(
  db: PrismaClient,
  school: DemoSchool,
  passwordHash: string | null,
): Promise<void> {
  const account = passwordHash
    ? { passwordHash, status: 'ACTIVE' as const, passwordChangedAt: new Date() }
    : { passwordHash: null, status: 'PENDING_ACTIVATION' as const };
  const people = [
    { ...school.admin, role: 'INSTITUTION_ADMIN' as const },
    ...school.students.map(({ userId, email }) => ({ userId, email, role: 'STUDENT' as const })),
  ];
  await db.$transaction([
    db.user.createMany({
      data: people.map(({ userId, email }) => ({ id: userId, email, ...account })),
    }),
    db.tenantMembership.createMany({
      data: people.map(({ userId, role }) => ({ userId, role, tenantId: school.id })),
    }),
    db.studentProfile.createMany({
      data: school.students.map((student) => ({
        id: student.profileId,
        studentId: student.studentId,
        userId: student.userId,
        tenantId: school.id,
        documentTypeCode: student.documentTypeCode,
        documentNumber: student.documentNumber,
      })),
    }),
  ]);
}

/** Fila de `students`: el id del perfil solo vive en `public`. */
function toStudentRow({ profileId, studentId, ...student }: DemoStudent) {
  void profileId;
  return { id: studentId, ...student };
}

/** Guarda en el schema del colegio estudiantes, consentimientos, campañas e inscripciones. */
export async function insertSchoolData(
  tenantDb: TenantPrismaClient,
  school: DemoSchool,
): Promise<void> {
  // La política vigente la crea la migración del colegio.
  const policy = await tenantDb.consentPolicy.findFirstOrThrow({ where: { isCurrent: true } });
  // Graduados nace con el colegio; aquí solo se le pone un inicio anterior a sus
  // inscripciones demo.
  const graduates = await tenantDb.campaign.findFirstOrThrow({ where: { systemKey: 'GRADUATES' } });
  await tenantDb.campaign.update({
    where: { id: graduates.id },
    data: { startsAt: school.graduatesStartsAt },
  });
  await tenantDb.$transaction([
    tenantDb.student.createMany({ data: school.students.map(toStudentRow) }),
    tenantDb.consentRecord.createMany({
      data: school.consents.map((consent) => ({ ...consent, policyVersion: policy.version })),
    }),
    tenantDb.campaign.createMany({
      data: school.campaigns.map((campaign) => ({
        ...campaign,
        createdByUserId: school.admin.userId,
      })),
    }),
    tenantDb.campaignEnrollment.createMany({
      data: [
        ...school.enrollments,
        ...school.graduatesEnrollments.map((enrollment) => ({
          ...enrollment,
          campaignOrigin: 'INSTITUTIONAL' as const,
          campaignId: graduates.id,
        })),
      ],
    }),
  ]);
}

/** Crea la campaña distrital, con alcance solo sobre los colegios demo. */
export async function createDistrictCampaign(db: PrismaClient, data: DemoData): Promise<void> {
  const superadmin = await db.user.findFirst({
    where: { isSuperAdmin: true },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  await db.districtCampaign.create({
    data: {
      ...data.districtCampaign,
      scope: 'TENANTS',
      scopeTenantIds: data.schools.map((school) => school.id),
      createdByUserId: superadmin?.id ?? data.schools[0].admin.userId,
    },
  });
}
