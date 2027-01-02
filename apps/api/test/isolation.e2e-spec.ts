import { randomUUID } from 'node:crypto';
import {
  CampaignOrigin,
  CampaignStatus,
  EnrollmentStatus,
  Role,
  StudentStatus,
  type CreateStudentRequest,
} from '@nexoedu/shared';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { runWithRequestContext } from '../src/common/context/request-context';
import { OneTimeTokenRepository } from '../src/core/auth/one-time-token.repository';
import {
  ACTIVATION_TOKEN_TTL_MS,
  OneTimeTokenService,
  hashToken,
} from '../src/core/auth/one-time-token.service';
import { PasswordHasher } from '../src/core/auth/password-hasher';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { ConsoleMailAdapter } from '../src/infrastructure/mail/adapters/console-mail.adapter';
import { MailService } from '../src/infrastructure/mail/mail.service';
import { TokenService } from '../src/core/auth/token.service';
import { bogotaToday } from '../src/modules/campaigns/eligibility.rules';
import { EligibilityService } from '../src/modules/campaigns/eligibility.service';
import { MetricsRunner } from '../src/modules/indicators/metrics-runner.service';
import { MyCampaignsService } from '../src/modules/campaigns/my-campaigns.service';
import { ConsentsService } from '../src/modules/consents/consents.service';
import { PublicIdentityWriter } from '../src/modules/students/public-identity.writer';
import { StudentIdentityService } from '../src/modules/students/student-identity.service';
import { closeTestApp, createTestApp, type TestApp } from './helpers/app';
import { cleanUp } from './helpers/db';
import {
  createStudent,
  createSchoolWithAdmin,
  createSuperAdmin,
  loginAs,
  type TestAccount,
  type TestSchool,
} from './helpers/fixtures';
import { asBinary, readRows } from './helpers/xlsx';

/**
 * Suite de aislamiento entre colegios (HU-20). Es la prueba de la promesa
 * principal de la arquitectura: un colegio nunca ve datos de otro.
 *
 * Usa dos colegios reales (A y B) creados con `POST /tenants`, cada uno con su
 * schema, su admin y sus estudiantes. Todo PR que toque datos de un colegio
 * agrega aquí su caso (CONTRIBUTING.md).
 */

let ctx: TestApp;
let superAdmin: TestAccount;
/** Cabecera del superadmin; se reutiliza para no gastar el límite de 5 logins por minuto. */
let superAdminAuth: string;
let schoolA: TestSchool;
let schoolB: TestSchool;
let adminA: string;
let adminB: string;
const studentsA: string[] = [];
const studentsB: string[] = [];

beforeAll(async () => {
  ctx = await createTestApp();
  superAdmin = await createSuperAdmin(ctx);
  superAdminAuth = await loginAs(ctx, superAdmin);
  [schoolA, schoolB] = await Promise.all([
    createSchoolWithAdmin(ctx, superAdminAuth, 'A'),
    createSchoolWithAdmin(ctx, superAdminAuth, 'B'),
  ]);
  for (let i = 0; i < 3; i++)
    studentsA.push(await createStudent(ctx, schoolA, { firstNames: `A${i}` }));
  for (let i = 0; i < 2; i++)
    studentsB.push(await createStudent(ctx, schoolB, { firstNames: `B${i}` }));
  adminA = await loginAs(ctx, schoolA.admin);
  adminB = await loginAs(ctx, schoolB.admin);
}, 120_000);

afterAll(async () => {
  try {
    if (ctx)
      await cleanUp(
        ctx,
        [schoolA?.id, schoolB?.id].filter(Boolean),
        [superAdmin?.userId].filter(Boolean),
      );
  } finally {
    await closeTestApp(ctx);
  }
}, 60_000);

/** Ids de una respuesta de `GET /students`. */
const idsOf = (body: { items: { id: string }[] }) => body.items.map((s) => s.id).sort();

describe('Aislamiento entre colegios', () => {
  it('cada colegio recibe su propio Graduados al provisionarse', async () => {
    const dbA = ctx.tenants.forSchema(schoolA.schemaName);
    const dbB = ctx.tenants.forSchema(schoolB.schemaName);
    const [campaignsA, campaignsB] = await Promise.all([
      dbA.campaign.findMany(),
      dbB.campaign.findMany(),
    ]);
    for (const campaigns of [campaignsA, campaignsB]) {
      expect(campaigns).toMatchObject([
        {
          title: 'Graduados',
          systemKey: 'GRADUATES',
          isSystemCampaign: true,
          status: CampaignStatus.ACTIVE,
          endsAt: null,
          createdByUserId: null,
          criteriaGrades: ['11'],
          criteriaStatuses: [StudentStatus.ACTIVE],
          criteriaReadyToGraduate: true,
          fieldsToUpdate: ['email', 'phone', 'address', 'localityId', 'neighborhoodId'],
        },
      ]);
    }
    const [graduatesA] = campaignsA;
    expect(await dbB.campaign.findUnique({ where: { id: graduatesA!.id } })).toBeNull();
  });

  it('la inscripción pertenece al colegio y es única por estudiante, origen y campaña', async () => {
    const dbA = ctx.tenants.forSchema(schoolA.schemaName);
    const dbB = ctx.tenants.forSchema(schoolB.schemaName);
    const campaign = await dbA.campaign.findFirstOrThrow({ where: { systemKey: 'GRADUATES' } });
    const data = {
      studentId: studentsA[0]!,
      campaignOrigin: CampaignOrigin.INSTITUTIONAL,
      campaignId: campaign.id,
      status: EnrollmentStatus.ENROLLED,
    };
    const enrollment = await dbA.campaignEnrollment.create({ data });
    await expect(dbA.campaignEnrollment.create({ data })).rejects.toMatchObject({ code: 'P2002' });
    await expect(dbB.campaignEnrollment.create({ data })).rejects.toMatchObject({ code: 'P2003' });
    expect(await dbB.campaignEnrollment.findUnique({ where: { id: enrollment.id } })).toBeNull();
  });

  it('un estudiante de A nunca ve ni toca campañas institucionales de B (HU-42, HU-44)', async () => {
    const eligibility = ctx.app.get(EligibilityService);
    const now = new Date();
    const campaignB = await ctx.tenants.forSchema(schoolB.schemaName).campaign.create({
      data: {
        title: 'Solo para B',
        description: 'Campaña sin criterios',
        status: CampaignStatus.ACTIVE,
        startsAt: new Date(now.getTime() - 60_000),
        endsAt: new Date(now.getTime() + 86_400_000),
        fieldsToUpdate: ['phone'],
        emailMessage: 'Gracias',
        createdByUserId: schoolB.admin.userId,
      },
    });
    const asSchool = (school: TestSchool, studentId: string) =>
      runWithRequestContext(
        {
          correlationId: randomUUID(),
          ip: '127.0.0.1',
          tenant: { id: school.id, schemaName: school.schemaName, accessMode: 'NORMAL' },
        },
        () => eligibility.listEligibleCampaigns(studentId, now),
      );

    const seenByB = await asSchool(schoolB, studentsB[0]!);
    expect(seenByB.map((c) => c.id)).toContain(campaignB.id);
    const seenByA = await asSchool(schoolA, studentsA[0]!);
    expect(seenByA.map((c) => c.id)).not.toContain(campaignB.id);
    // Un id de B consultado con el colegio de A no encuentra al estudiante.
    expect(await asSchool(schoolA, studentsB[0]!)).toEqual([]);
    // Inscribirse o actualizar datos en la campaña de B desde A responde 404 (HU-44).
    const myCampaigns = ctx.app.get(MyCampaignsService);
    const { userId } = await ctx.tenants
      .forSchema(schoolA.schemaName)
      .student.findUniqueOrThrow({ where: { id: studentsA[0]! } });
    const asStudentA = <T>(work: () => Promise<T>) =>
      runWithRequestContext(
        {
          correlationId: randomUUID(),
          ip: '127.0.0.1',
          tenant: { id: schoolA.id, schemaName: schoolA.schemaName, accessMode: 'NORMAL' },
        },
        work,
      );
    await expect(
      asStudentA(() => myCampaigns.enroll(userId, 'INSTITUTIONAL', campaignB.id)),
    ).rejects.toMatchObject({ status: 404 });
    const mail = vi.spyOn(ctx.app.get(MailService), 'send').mockResolvedValue(undefined);
    try {
      await expect(
        asStudentA(() => myCampaigns.updateData(userId, 'INSTITUTIONAL', campaignB.id, {})),
      ).rejects.toMatchObject({ status: 404 });
      expect(mail).not.toHaveBeenCalled();
    } finally {
      mail.mockRestore();
    }
    expect(
      await ctx.tenants
        .forSchema(schoolB.schemaName)
        .campaignEnrollment.count({ where: { campaignId: campaignB.id } }),
    ).toBe(0);
    // La cerramos para no gastar el tope de 20 abiertas que prueba la suite de HU-43.
    await ctx.tenants
      .forSchema(schoolB.schemaName)
      .campaign.update({ where: { id: campaignB.id }, data: { status: CampaignStatus.CLOSED } });
  });

  it('el aviso de una campaña de A no le llega a nadie de B (HU-43, HU-50)', async () => {
    // Un estudiante de cada colegio con cuenta activa: sin cuenta no hay a quién avisar.
    const [userA, userB] = await Promise.all(
      (
        [
          [schoolA, studentsA[0]!],
          [schoolB, studentsB[0]!],
        ] as const
      ).map(async ([school, studentId]) => {
        const email = `aviso-${randomUUID()}@example.test`;
        const user = await ctx.db.user.create({ data: { email, status: 'ACTIVE' } });
        const db = ctx.tenants.forSchema(school.schemaName);
        const where = { id: studentId };
        const { userId } = await db.student.findUniqueOrThrow({ where });
        await db.student.update({ where, data: { userId: user.id } });
        return { id: user.id, studentId, previousId: userId, db };
      }),
    );
    try {
      const { body } = await ctx
        .api()
        .post('/campaigns')
        .set('Authorization', adminA)
        .send({
          title: 'Aviso solo para A',
          description: 'Sin criterios',
          emailMessage: 'Gracias',
          fieldsToUpdate: ['phone'],
          startsAt: new Date(Date.now() + 60_000).toISOString(),
          endsAt: new Date(Date.now() + 86_400_000).toISOString(),
          status: 'ACTIVE',
        })
        .expect(201);
      const notices = await ctx.db.notification.findMany({
        where: { title: 'Nueva campaña: Aviso solo para A' },
      });
      expect(notices.map((n) => n.userId)).toEqual([userA!.id]);
      expect(notices[0]!.tenantId).toBe(schoolA.id);
      // Se borra para no alterar las listas de campañas que revisan otros casos.
      await ctx.tenants.forSchema(schoolA.schemaName).campaign.delete({ where: { id: body.id } });
    } finally {
      // Los demás casos esperan las cuentas originales.
      for (const { id, studentId, previousId, db } of [userA!, userB!]) {
        await db.student.update({ where: { id: studentId }, data: { userId: previousId } });
        await ctx.db.notification.deleteMany({ where: { userId: id } });
        await ctx.db.user.delete({ where: { id } });
      }
    }
  });

  it('un colegio no puede mover las etapas de la campaña de otro (HU-113)', async () => {
    const campaignA = await ctx.tenants
      .forSchema(schoolA.schemaName)
      .campaign.findFirstOrThrow({ where: { systemKey: 'GRADUATES' } });
    const tokenB = await loginAs(ctx, schoolB.admin);
    await ctx
      .api()
      .post(`/campaigns/${campaignA.id}/stages/advance`)
      .set('Authorization', tokenB)
      .send({ fromStage: 0, message: 'No debería pasar.', sendEmail: false })
      .expect(404);
  });

  it('el seguimiento de una campaña de A pedido por el admin de B responde 404 (HU-47)', async () => {
    const graduatesA = await ctx.tenants
      .forSchema(schoolA.schemaName)
      .campaign.findFirstOrThrow({ where: { systemKey: 'GRADUATES' } });
    const url = `/campaigns/INSTITUTIONAL/${graduatesA.id}/follow-up`;
    await ctx.api().get(url).set('Authorization', adminA).expect(200);
    await ctx.api().get(url).set('Authorization', adminB).expect(404);
    await ctx.api().get(`${url}.xlsx`).set('Authorization', adminB).expect(404);
  });

  it('el admin de A solo ve los estudiantes de A (y el de B solo los de B)', async () => {
    const listA = await ctx.api().get('/students').set('Authorization', adminA).expect(200);
    expect(idsOf(listA.body)).toEqual([...studentsA].sort());
    expect(listA.body.total).toBe(studentsA.length);

    const listB = await ctx.api().get('/students').set('Authorization', adminB).expect(200);
    expect(idsOf(listB.body)).toEqual([...studentsB].sort());
  });

  it('las métricas de cada colegio cuentan solo lo de su schema (HU-53)', async () => {
    const today = bogotaToday(new Date());
    const metricDate = new Date(`${today}T00:00:00Z`);
    await ctx.app.get(MetricsRunner).runForDate(today, 'all');

    const total = async (school: TestSchool) => {
      const row = await ctx.db.schoolMetricDaily.findFirstOrThrow({
        where: {
          tenantId: school.id,
          metricDate,
          metricKey: 'students_total',
          dimensionKey: 'all',
        },
      });
      return row.value.toNumber();
    };
    expect(await total(schoolA)).toBe(studentsA.length);
    expect(await total(schoolB)).toBe(studentsB.length);
    await ctx.db.districtMetricDaily.deleteMany({ where: { metricDate } });
  });

  it('el tablero de cada admin muestra solo su colegio (HU-53)', async () => {
    await ctx.app.get(MetricsRunner).runForDate(bogotaToday(new Date()), 'all');
    for (const [school, token, students] of [
      [schoolA, adminA, studentsA],
      [schoolB, adminB, studentsB],
    ] as const) {
      const response = await ctx.api().get('/indicators/school').set('Authorization', token);
      expect(response.body).toMatchObject({
        tenantId: school.id,
        studentsTotal: { latest: students.length },
      });
    }
    // El colegio no se puede pedir por parámetro.
    await ctx
      .api()
      .get(`/indicators/school?tenantId=${schoolB.id}`)
      .set('Authorization', adminA)
      .expect(400);
  });

  it('el Excel de indicadores trae solo el colegio de la sesión (HU-57)', async () => {
    for (const [token, students] of [
      [adminA, studentsA],
      [adminB, studentsB],
    ] as const) {
      const response = await asBinary(
        ctx.api().get('/indicators/school.xlsx').set('Authorization', token),
      ).expect(200);
      const totals = (await readRows(response)).map((row) => row.slice(1));
      expect(totals).toContainEqual(['Estudiantes', 'Total', '', '', students.length]);
    }
    // El colegio tampoco se puede pedir por parámetro.
    await ctx
      .api()
      .get(`/indicators/school.xlsx?tenantId=${schoolB.id}`)
      .set('Authorization', adminA)
      .expect(400);
  });

  it('el admin de un colegio no puede leer la auditoría (HU-16)', async () => {
    for (const token of [adminA, adminB]) {
      const response = await ctx.api().get('/audit-logs').set('Authorization', token).expect(403);
      expect(response.body).toMatchObject({ statusCode: 403 });
    }
    // Mandar el colegio por query o cabecera tampoco abre la puerta.
    await ctx
      .api()
      .get('/audit-logs')
      .query({ tenantId: schoolB.id })
      .set('Authorization', adminA)
      .set('X-Tenant-Id', schoolB.id)
      .expect(403);
  });

  it('pedir un estudiante de B con la sesión de A responde 404, no 403', async () => {
    const response = await ctx
      .api()
      .get(`/students/${studentsB[0]}`)
      .set('Authorization', adminA)
      .expect(404);
    expect(response.body).toMatchObject({ code: 'NOT_FOUND' });
    // Y el mismo id sí existe para su propio colegio.
    await ctx.api().get(`/students/${studentsB[0]}`).set('Authorization', adminB).expect(200);
  });

  it('buscar o filtrar desde A nunca trae estudiantes de B (HU-28)', async () => {
    const detailB = await ctx
      .api()
      .get(`/students/${studentsB[0]}`)
      .set('Authorization', adminB)
      .expect(200);
    const search = await ctx
      .api()
      .get('/students')
      .set('Authorization', adminA)
      .query({ search: detailB.body.documentNumber })
      .expect(200);
    expect(search.body).toMatchObject({ items: [], total: 0 });

    // Los mismos filtros que en B sí traen algo, pero en A solo salen los de A.
    for (const query of [{ grade: '9' }, { status: 'ACTIVE' }, { freshness: 'RED' }]) {
      const list = await ctx
        .api()
        .get('/students')
        .set('Authorization', adminA)
        .query(query)
        .expect(200);
      expect(idsOf(list.body)).toEqual([...studentsA].sort());
    }
  });

  it('un pendiente de activar de B no aparece al filtrar pendientes desde A (HU-39)', async () => {
    // La cuenta y la membresía van en public, que es de donde sale el filtro.
    const pending = await ctx.db.user.create({
      data: { email: `pendiente-b-${randomUUID()}@example.test` },
    });
    // La limpieza borra la cuenta junto con las demás del colegio B, por su membresía.
    await ctx.db.tenantMembership.create({
      data: { userId: pending.id, tenantId: schoolB.id, role: 'STUDENT' },
    });
    const dbB = ctx.tenants.forSchema(schoolB.schemaName);
    const { userId } = await dbB.student.findUniqueOrThrow({ where: { id: studentsB[0]! } });
    await dbB.student.update({ where: { id: studentsB[0]! }, data: { userId: pending.id } });

    const listPending = (token: string) =>
      ctx
        .api()
        .get('/students')
        .set('Authorization', token)
        .query({ pendingActivation: 'true' })
        .expect(200);
    try {
      expect((await listPending(adminA)).body).toMatchObject({ items: [], total: 0 });
      expect(idsOf((await listPending(adminB)).body)).toEqual([studentsB[0]]);
    } finally {
      await dbB.student.update({ where: { id: studentsB[0]! }, data: { userId } });
    }
  });

  it('pedir el detalle de B desde A no deja rastro de STUDENT_VIEWED (HU-28)', async () => {
    const before = await ctx.db.auditLog.count({
      where: { action: 'STUDENT_VIEWED', entityId: studentsB[1] },
    });
    await ctx.api().get(`/students/${studentsB[1]}`).set('Authorization', adminA).expect(404);
    const after = await ctx.db.auditLog.count({
      where: { action: 'STUDENT_VIEWED', entityId: studentsB[1] },
    });
    expect(after).toBe(before);
  });

  it('editar un estudiante de B desde A responde 404 y B queda igual (HU-29)', async () => {
    const db = ctx.tenants.forSchema(schoolB.schemaName);
    const before = await db.student.findUniqueOrThrow({ where: { id: studentsB[0] } });
    await ctx
      .api()
      .patch(`/students/${studentsB[0]}`)
      .set('Authorization', adminA)
      .send({ gradeCode: '10', status: 'INACTIVE' })
      .expect(404);

    const after = await db.student.findUniqueOrThrow({ where: { id: studentsB[0] } });
    expect(after).toEqual(before);
    expect(await db.dataChangeHistory.count({ where: { studentId: studentsB[0] } })).toBe(0);
  });

  it('corregir los datos personales de B desde A responde 404 y B queda igual (HU-103)', async () => {
    const db = ctx.tenants.forSchema(schoolB.schemaName);
    const before = await db.student.findUniqueOrThrow({ where: { id: studentsB[0] } });
    await ctx
      .api()
      .patch(`/students/${studentsB[0]}/personal-data`)
      .set('Authorization', adminA)
      .set('X-Tenant-Id', schoolB.id)
      .send({ firstNames: 'Otro', documentNumber: randomUUID().replaceAll('-', '') })
      .expect(404);

    expect(await db.student.findUniqueOrThrow({ where: { id: studentsB[0] } })).toEqual(before);
  });

  it('el historial de un estudiante de A pedido por el admin de B responde 404 (HU-32)', async () => {
    const id = studentsA[0]!;
    await ctx
      .api()
      .patch(`/students/${id}`)
      .set('Authorization', adminA)
      .send({ groupName: 'Historial' })
      .expect(200);

    const response = await ctx
      .api()
      .get(`/students/${id}/history`)
      .set('Authorization', adminB)
      .expect(404);
    expect(response.body).toMatchObject({ code: 'NOT_FOUND' });
    // Su propio colegio sí lo ve.
    const own = await ctx
      .api()
      .get(`/students/${id}/history`)
      .set('Authorization', adminA)
      .expect(200);
    expect(own.body.total).toBeGreaterThan(0);
  });

  it('graduar desde A a un estudiante de B lo salta como NOT_FOUND (HU-34)', async () => {
    const db = ctx.tenants.forSchema(schoolB.schemaName);
    const id = studentsB[0]!;
    // Lo dejamos listo para graduarse: así lo único que lo salva es el colegio.
    const original = await db.student.findUniqueOrThrow({ where: { id } });
    await db.student.update({ where: { id }, data: { gradeCode: '11', readyToGraduate: true } });
    try {
      const response = await ctx
        .api()
        .post('/students/graduate')
        .set('Authorization', adminA)
        .send({ studentIds: [id] })
        .expect(200);
      expect(response.body).toEqual({
        graduated: 0,
        skipped: [{ studentId: id, reason: 'NOT_FOUND' }],
      });
      expect(await db.student.findUniqueOrThrow({ where: { id } })).toMatchObject({
        status: 'ACTIVE',
        graduatedAt: null,
      });
      expect(await db.dataChangeHistory.count({ where: { studentId: id } })).toBe(0);
    } finally {
      // Otras pruebas de la suite esperan a B como estaba.
      await db.student.update({
        where: { id },
        data: { gradeCode: original.gradeCode, readyToGraduate: original.readyToGraduate },
      });
    }
  });

  it('mandar el colegio B por cabecera no cambia de colegio', async () => {
    const list = await ctx
      .api()
      .get('/students')
      .set('Authorization', adminA)
      .set('X-Tenant-Id', schoolB.id)
      .set('X-Tenant-Schema', schoolB.schemaName)
      .expect(200);
    expect(idsOf(list.body)).toEqual([...studentsA].sort());

    await ctx
      .api()
      .get(`/students/${studentsB[0]}`)
      .set('Authorization', adminA)
      .set('X-Tenant-Id', schoolB.id)
      .expect(404);
  });

  it('mandar el colegio por query se rechaza (400): la API no acepta ese parámetro', async () => {
    const response = await ctx
      .api()
      .get('/students')
      .set('Authorization', adminA)
      .query({ tenantId: schoolB.id })
      .expect(400);
    expect(response.body.code).toBe('VALIDATION_FAILED');
  });

  it('un token válido de A con el colegio de B en sus claims no da acceso a B', async () => {
    // Simula una sesión vieja o un claim alterado firmado por el servidor:
    // el colegio sale de la membresía en la base, no del token.
    const tokens = ctx.app.get(TokenService);
    const forged = tokens.signAccessToken(
      {
        id: schoolA.admin.userId,
        email: schoolA.admin.email,
        role: Role.INSTITUTION_ADMIN,
        tenantId: schoolB.id,
        tenantName: null,
        mustConsent: false,
      },
      randomUUID(),
    );
    await ctx.api().get('/students').set('Authorization', `Bearer ${forged}`).expect(403);
    await ctx
      .api()
      .get(`/students/${studentsB[0]}`)
      .set('Authorization', `Bearer ${forged}`)
      .expect(403);
  });

  it('un token con la firma cambiada se rechaza (401)', async () => {
    const [header, , signature] = adminA.replace('Bearer ', '').split('.');
    const payload = Buffer.from(
      JSON.stringify({ sub: schoolB.admin.userId, role: 'INSTITUTION_ADMIN', tid: schoolB.id }),
    ).toString('base64url');
    await ctx
      .api()
      .get('/students')
      .set('Authorization', `Bearer ${header}.${payload}.${signature}`)
      .expect(401);
  });

  it('peticiones en paralelo de A y B no se mezclan', async () => {
    const requests = Array.from({ length: 40 }, (_, i) => (i % 2 === 0 ? 'A' : 'B'));
    const results = await Promise.all(
      requests.map(async (school) => {
        const response = await ctx
          .api()
          .get('/students')
          .set('Authorization', school === 'A' ? adminA : adminB);
        return { school, status: response.status, ids: idsOf(response.body) };
      }),
    );
    for (const result of results) {
      expect(result.status).toBe(200);
      expect(result.ids).toEqual([...(result.school === 'A' ? studentsA : studentsB)].sort());
    }
  });

  it('el superadmin no entra a datos de colegio sin acceso contextual (403, llega en S4)', async () => {
    const sa = await loginAs(ctx, superAdmin);
    await ctx
      .api()
      .get('/students')
      .set('Authorization', sa)
      .set('X-Tenant-Id', schoolA.id)
      .expect(403);
  });

  it('si el colegio se desactiva, su admin ya no puede iniciar sesión (falla cerrado)', async () => {
    // Las sesiones ya abiertas caen cuando vence la caché de 30 s del guard
    // (contratos.md §5.1); aquí probamos lo inmediato: no se abren sesiones nuevas.
    await ctx.db.tenant.update({ where: { id: schoolB.id }, data: { status: 'INACTIVE' } });
    try {
      await ctx
        .api()
        .post('/auth/login')
        .send({ email: schoolB.admin.email, password: schoolB.admin.password })
        .expect(401);
    } finally {
      await ctx.db.tenant.update({ where: { id: schoolB.id }, data: { status: 'ACTIVE' } });
    }
  });

  it('el detalle del superadmin cuenta en cada colegio solo sus propios estudiantes', async () => {
    const sa = await loginAs(ctx, superAdmin);
    const detailA = await ctx.api().get(`/tenants/${schoolA.id}`).set('Authorization', sa);
    const detailB = await ctx.api().get(`/tenants/${schoolB.id}`).set('Authorization', sa);
    expect(detailA.body.studentCount).toBe(studentsA.length);
    expect(detailB.body.studentCount).toBe(studentsB.length);
  });

  it('sin sesión no hay datos de ningún colegio (401)', async () => {
    await ctx.api().get('/students').expect(401);
    await ctx.api().get(`/students/${studentsA[0]}`).expect(401);
  });
});

describe('Acceso contextual del superadmin (HU-21)', () => {
  const read = (path: string, schoolId: string) =>
    ctx.api().get(path).set('Authorization', superAdminAuth).set('X-Tenant-Id', schoolId);
  const openAccess = (schoolId: string) =>
    ctx
      .api()
      .post(`/tenants/${schoolId}/contextual-access`)
      .set('Authorization', superAdminAuth)
      .send({ reason: 'Prueba de aislamiento entre colegios' })
      .expect(201);

  it('cada consulta queda auditada con el patrón de la ruta, sin ids ni búsqueda', async () => {
    await openAccess(schoolA.id);
    const correlationId = randomUUID();
    await read('/students?search=A1', schoolA.id)
      .set('x-correlation-id', correlationId)
      .expect(200);
    const detailId = randomUUID();
    await read(`/students/${studentsA[0]}`, schoolA.id)
      .set('x-correlation-id', detailId)
      .expect(200);

    const requestLog = (id: string) =>
      ctx.db.auditLog.findMany({
        where: { correlationId: id, action: 'CONTEXTUAL_ACCESS_REQUEST' },
      });
    const [list, ...rest] = await requestLog(correlationId);
    expect(rest).toEqual([]);
    expect(list).toMatchObject({
      actorUserId: superAdmin.userId,
      tenantId: schoolA.id,
      accessMode: 'CONTEXTUAL_ACCESS',
    });
    expect(list?.metadata).toEqual({ method: 'GET', route: '/students' });
    const [detail] = await requestLog(detailId);
    expect(detail?.metadata).toEqual({ method: 'GET', route: '/students/:id' });
    await ctx.api().delete('/contextual-access').set('Authorization', superAdminAuth).expect(204);
  });

  it('las exportaciones con datos personales quedan fuera del modo soporte (403)', async () => {
    await openAccess(schoolA.id);
    // Con un id cualquiera: se niega antes de buscar el lote o la campaña.
    for (const path of [
      `/imports/${randomUUID()}/errors.xlsx`,
      `/campaigns/INSTITUTIONAL/${randomUUID()}/follow-up.xlsx`,
    ]) {
      const response = await read(path, schoolA.id).expect(403);
      expect(response.body.code).toBe('FORBIDDEN');
      // La misma ruta sí existe para el administrador del colegio.
      await ctx.api().get(path).set('Authorization', adminA).expect(404);
    }
    await ctx.api().delete('/contextual-access').set('Authorization', superAdminAuth).expect(204);
  });

  it('si el colegio se desactiva con la sesión vigente, deja de leer (403)', async () => {
    await openAccess(schoolA.id);
    await read('/students', schoolA.id).expect(200);
    await ctx.db.tenant.update({ where: { id: schoolA.id }, data: { status: 'INACTIVE' } });
    try {
      await read('/students', schoolA.id).expect(403);
    } finally {
      await ctx.db.tenant.update({ where: { id: schoolA.id }, data: { status: 'ACTIVE' } });
      await ctx.api().delete('/contextual-access').set('Authorization', superAdminAuth).expect(204);
    }
  });

  it('sin sesión, la cabecera no da acceso (403)', async () => {
    const response = await read('/students', schoolA.id).expect(403);
    expect(response.body.code).toBe('FORBIDDEN');
  });

  it('con sesión vigente lee solo ese colegio, y queda auditado como contextual', async () => {
    await openAccess(schoolA.id);
    const { body } = await read('/students', schoolA.id).expect(200);
    expect(idsOf(body)).toEqual([...studentsA].sort());
    await read(`/students/${studentsB[0]}`, schoolA.id).expect(404);
    await read('/students', schoolB.id).expect(403);
    await ctx
      .api()
      .head('/students')
      .set('Authorization', superAdminAuth)
      .set('X-Tenant-Id', schoolA.id)
      .expect(403);
    await ctx
      .api()
      .head('/students')
      .set('Authorization', superAdminAuth)
      .set('X-Tenant-Id', schoolB.id)
      .expect(403);

    await read(`/students/${studentsA[0]}`, schoolA.id).expect(200);
    const entry = await ctx.db.auditLog.findFirstOrThrow({
      where: { actorUserId: superAdmin.userId, action: 'STUDENT_VIEWED' },
    });
    expect(entry).toMatchObject({ tenantId: schoolA.id, accessMode: 'CONTEXTUAL_ACCESS' });
  });

  it('es de solo lectura: no deja crear ni editar (403)', async () => {
    await ctx
      .api()
      .post('/students')
      .set('Authorization', superAdminAuth)
      .set('X-Tenant-Id', schoolA.id)
      .send({})
      .expect(403);
    await ctx
      .api()
      .patch(`/students/${studentsA[0]}`)
      .set('Authorization', superAdminAuth)
      .set('X-Tenant-Id', schoolA.id)
      .send({ gradeCode: '10' })
      .expect(403);
  });

  it('una sesión vencida ya no sirve (403)', async () => {
    await openAccess(schoolA.id);
    await ctx.db.tenantAccessSession.updateMany({
      where: { superAdminId: superAdmin.userId, closedAt: null },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    await read('/students', schoolA.id).expect(403);
  });

  it('una sesión cerrada ya no sirve (403)', async () => {
    await openAccess(schoolA.id);
    await read('/students', schoolA.id).expect(200);
    await ctx.api().delete('/contextual-access').set('Authorization', superAdminAuth).expect(204);
    await read('/students', schoolA.id).expect(403);
  });

  it('la cabecera de un administrador de colegio se ignora', async () => {
    const { body } = await ctx
      .api()
      .get('/students')
      .set('Authorization', adminA)
      .set('X-Tenant-Id', schoolB.id)
      .expect(200);
    expect(idsOf(body)).toEqual([...studentsA].sort());
  });
});

describe('Activación de estudiantes', () => {
  it('solo el propio colegio reenvía el enlace y solo una activación abre sesión', async () => {
    const email = `activation-${randomUUID()}@example.test`;
    const account = await ctx.db.user.create({
      data: {
        email,
        memberships: { create: { tenantId: schoolA.id, role: 'STUDENT' } },
      },
    });
    const studentId = await createStudent(ctx, schoolA);
    await ctx.tenants.forSchema(schoolA.schemaName).student.update({
      where: { id: studentId },
      data: { userId: account.id, birthDate: new Date('2020-01-01') },
    });
    const tokens = ctx.app.get(OneTimeTokenService);
    const expired = await tokens.issue(account.id, 'ACTIVATION', -1);
    await ctx.api().get(`/auth/activation/${expired}`).expect(410);
    const previous = await tokens.issue(account.id, 'ACTIVATION', ACTIVATION_TOKEN_TTL_MS);
    // El enlace se arma dentro de `send`, así que se mira lo que llega al proveedor.
    const mail = vi.spyOn(ConsoleMailAdapter.prototype, 'deliver');
    let activationUrl: string;
    try {
      const path = `/students/${studentId}/resend-invitation`;
      await ctx.api().post(path).set('Authorization', adminB).expect(404);
      expect(mail).not.toHaveBeenCalled();
      await ctx.api().post(path).set('Authorization', adminA).expect(204);
      expect(mail).toHaveBeenCalledOnce();
      const { message } = mail.mock.calls[0][0];
      expect(message).toMatchObject({ to: email, template: 'STUDENT_INVITATION' });
      activationUrl = message.data.activationUrl;
    } finally {
      mail.mockRestore();
    }

    const token = new URL(activationUrl).pathname.split('/').at(-1);
    const invalid = await ctx.api().get(`/auth/activation/${previous}`).expect(410);
    expect(invalid.body.code).toBe('TOKEN_EXPIRED_OR_USED');
    const invitations = ctx.app.get(OneTimeTokenRepository);
    await expect(
      invitations.activateAccount(account.id, hashToken(previous), 'hash-de-prueba'),
    ).resolves.toBe(false);
    expect(await ctx.db.user.findUnique({ where: { id: account.id } })).toMatchObject({
      status: 'PENDING_ACTIVATION',
      passwordHash: null,
    });
    const info = await ctx.api().get(`/auth/activation/${token}`).expect(200);
    expect(info.body).toEqual({ email, requiresGuardianConsent: true });
    await ctx.api().post('/auth/activate').send({ token, password: 'corta' }).expect(400);
    const common = await ctx
      .api()
      .post('/auth/activate')
      .send({ token, password: '1234567890' })
      .expect(400);
    expect(common.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: [{ field: 'password' }],
    });

    const password = `Prueba-${randomUUID()}`;
    const attempts = await Promise.all([
      ctx.api().post('/auth/activate').send({ token, password }),
      ctx.api().post('/auth/activate').send({ token, password }),
    ]);
    expect(attempts.map(({ status }) => status).sort()).toEqual([200, 410]);
    const success = attempts.find(({ status }) => status === 200);
    expect(success?.headers['set-cookie']?.[0]).toContain('nx_refresh=');
    expect(success?.body.user).toMatchObject({ email, role: 'STUDENT', tenantId: schoolA.id });
    expect(await ctx.db.refreshToken.count({ where: { userId: account.id } })).toBe(1);
    expect(await ctx.db.user.findUnique({ where: { id: account.id } })).toMatchObject({
      status: 'ACTIVE',
      passwordHash: expect.stringMatching(/^\$argon2id\$/),
    });

    // Con la cuenta ya activa, reenviar la invitación no manda otro correo.
    const mailAfter = vi.spyOn(ctx.app.get(MailService), 'send').mockResolvedValue(undefined);
    try {
      const gone = await ctx
        .api()
        .post(`/students/${studentId}/resend-invitation`)
        .set('Authorization', adminA)
        .expect(410);
      expect(gone.body.code).toBe('TOKEN_EXPIRED_OR_USED');
      expect(mailAfter).not.toHaveBeenCalled();
    } finally {
      mailAfter.mockRestore();
    }
  });
});

describe('Transacción de identidad entre public y el colegio', () => {
  it('revierte todas las identidades del bloque si falla la escritura en el colegio', async () => {
    const db = ctx.tenants.forSchema(schoolA.schemaName);
    const existing = await db.student.findUniqueOrThrow({ where: { id: studentsA[0] } });
    const inputs = Array.from({ length: 2 }, () => {
      const studentId = randomUUID();
      return {
        studentId,
        documentTypeCode: existing.documentTypeCode,
        documentNumber: studentId.replaceAll('-', '').toUpperCase(),
        email: `est-${studentId}@example.test`,
      };
    });
    const writer = ctx.app.get(PublicIdentityWriter);
    const requestContext = {
      correlationId: randomUUID(),
      ip: '127.0.0.1',
      tenant: { id: schoolA.id, schemaName: schoolA.schemaName, accessMode: 'NORMAL' as const },
    };
    const userIds: string[] = [];

    await expect(
      runWithRequestContext(requestContext, () =>
        ctx.tenants.forCurrentTenant().$transaction(async (tx) => {
          const identities = await writer.createManyStudentIdentities(tx, inputs);
          userIds.push(...identities.map(({ userId }) => userId));
          const data = existing;
          await tx.student.createMany({
            data: inputs.map((input, index) => ({
              ...data,
              id: input.studentId,
              userId: identities[index].userId,
              documentNumber: index === 0 ? input.documentNumber : existing.documentNumber,
              email: input.email,
            })),
          });
        }),
      ),
    ).rejects.toMatchObject({ code: 'P2002' });

    expect(userIds).toHaveLength(inputs.length);
    expect(await ctx.db.user.count({ where: { id: { in: userIds } } })).toBe(0);
    expect(await ctx.db.tenantMembership.count({ where: { userId: { in: userIds } } })).toBe(0);
    expect(await ctx.db.studentProfile.count({ where: { userId: { in: userIds } } })).toBe(0);
    expect(await db.student.count({ where: { userId: { in: userIds } } })).toBe(0);
  });
});

describe('Consulta global de identidades', () => {
  it('identifica el colegio de cada documento y busca correos de cualquier rol', async () => {
    const fixtures = [
      { school: schoolA, studentId: studentsA[0] },
      { school: schoolB, studentId: studentsB[0] },
    ];
    const documents = await Promise.all(
      fixtures.map(async ({ school, studentId }) => {
        const student = await ctx.tenants
          .forSchema(school.schemaName)
          .student.findUniqueOrThrow({ where: { id: studentId } });
        const { documentNumber, documentTypeCode, email, userId } = student;
        await ctx.db.user.create({
          data: {
            id: userId,
            email,
            memberships: { create: { tenantId: school.id, role: 'STUDENT' } },
            studentProfile: {
              create: { documentNumber, documentTypeCode, tenantId: school.id, studentId },
            },
          },
        });
        return { documentNumber, tenantId: school.id, userId };
      }),
    );
    const identity = ctx.app.get(StudentIdentityService);
    const missing = randomUUID().replaceAll('-', '').toUpperCase();
    const missingEmail = `${missing.toLowerCase()}@example.test`;

    await expect(identity.findTakenDocument(documents[0].documentNumber)).resolves.toMatchObject(
      documents[0],
    );
    await expect(identity.findTakenDocument(missing)).resolves.toBeUndefined();
    const numbers = documents.map(({ documentNumber }) => documentNumber);
    const matches = await identity.findTakenDocuments([...numbers, numbers[0], missing]);
    expect(matches).toHaveLength(2);
    expect(matches).toEqual(expect.arrayContaining(documents));
    await expect(identity.isEmailTaken(schoolA.admin.email)).resolves.toBe(true);
    await expect(identity.isEmailTaken(missingEmail)).resolves.toBe(false);
    await expect(identity.findTakenEmails([schoolA.admin.email, missingEmail])).resolves.toEqual([
      { email: schoolA.admin.email, userId: schoolA.admin.userId },
    ]);
  });
});

describe('Traslados y retiros entre colegios', () => {
  it('un colegio no ve ni responde las peticiones de otro, ni retira a sus estudiantes', async () => {
    const studentId = await createStudent(ctx, schoolA);
    const db = ctx.tenants.forSchema(schoolA.schemaName);
    const request = await db.exitRequest.create({
      data: { studentId, kind: 'TRANSFER', requestedBy: 'STUDENT', reason: 'Nos mudamos' },
    });
    const as = (auth: string) => ({
      list: () => ctx.api().get('/exit-requests').set('Authorization', auth).expect(200),
      post: (path: string, body: object = {}) =>
        ctx.api().post(path).set('Authorization', auth).send(body),
    });

    expect(idsOf((await as(adminA).list()).body)).toContain(request.id);
    expect(idsOf((await as(adminB).list()).body)).not.toContain(request.id);
    await as(adminB).post(`/exit-requests/${request.id}/accept`).expect(404);
    await as(adminB).post(`/exit-requests/${request.id}/reject`, { note: 'No' }).expect(404);
    await as(adminB)
      .post(`/students/${studentId}/withdraw`, { kind: 'WITHDRAWAL', reason: 'No' })
      .expect(404);
    // Todo sigue igual en el colegio A.
    await expect(
      db.student.findUniqueOrThrow({
        where: { id: studentId },
        include: { exitRequests: true },
      }),
    ).resolves.toMatchObject({ withdrawnAt: null, exitRequests: [{ status: 'PENDING' }] });
  });
});

describe('Perfil propio del estudiante', () => {
  it('un egresado inicia sesión, ve solo su perfil y recibe el semáforo vigente', async () => {
    const password = `Prueba-${randomUUID()}`;
    const email = `perfil-${randomUUID()}@example.test`;
    const account = await ctx.db.user.create({
      data: {
        email,
        status: 'ACTIVE',
        passwordHash: await ctx.app.get(PasswordHasher).hash(password),
        memberships: { create: { tenantId: schoolA.id, role: 'STUDENT' } },
      },
    });
    const id = await createStudent(ctx, schoolA);
    const otherId = await createStudent(ctx, schoolB);
    const updated = new Date();
    await ctx.tenants.forSchema(schoolA.schemaName).student.update({
      where: { id },
      data: {
        userId: account.id,
        email,
        status: 'ALUMNI',
        dataUpdatedAt: updated,
        firstNames: 'Nombre Colegio',
        lastNames: 'Apellido A',
      },
    });
    // Aunque el UUID esté presente en dos schemas, el perfil sale de la membresía activa.
    await ctx.tenants.forSchema(schoolB.schemaName).student.update({
      where: { id: otherId },
      data: { userId: account.id, firstNames: 'Otro', lastNames: 'Colegio B' },
    });
    const authorization = await loginAs(ctx, { userId: account.id, email, password });
    // El nombre de la sesión también sale del colegio de la membresía, aunque se mande otro.
    const me = await ctx
      .api()
      .get('/me')
      .set('Authorization', authorization)
      .set('X-Tenant-Id', schoolB.id)
      .expect(200);
    expect(me.body.displayName).toBe('Nombre Apellido');

    const ownRequest = () => ctx.api().get('/consents/me').set('Authorization', authorization);
    const base = await ctx
      .api()
      .get('/consents/current-policy')
      .set('Authorization', authorization)
      .expect(200);
    expect(base.body.version).toBe('base-2026-12');
    expect(base.body.isBaseText).toBe(true);
    expect(base.body.content).toContain('pendiente de revisión del colegio');
    expect((await ownRequest().expect(200)).body).toEqual({
      mustConsent: true,
      requiresGuardianConsent: true,
    });
    await ctx.api().get('/me/student').set('Authorization', authorization).expect(403);
    const accept = () => ctx.api().post('/consents').set('Authorization', authorization);
    await accept().send({ givenBy: 'GUARDIAN' }).expect(400);
    await accept().send({ givenBy: 'STUDENT' }).expect(400);
    const guardian = {
      fullName: 'Acudiente de prueba',
      documentTypeCode: 'CC',
      documentNumber: '123FAKE',
      relationship: 'Madre',
    };
    await accept()
      .send({ givenBy: 'GUARDIAN', guardian: { ...guardian, documentTypeCode: 'NO_EXISTE' } })
      .expect(400);
    await accept()
      .set('User-Agent', 'Prueba HU-31')
      .send({ givenBy: 'GUARDIAN', guardian })
      .expect(201);
    expect((await ownRequest().expect(200)).body.mustConsent).toBe(false);
    const records = ctx.tenants.forSchema(schoolA.schemaName).consentRecord;
    const record = await records.findFirstOrThrow({ where: { studentId: id } });
    expect(record).toMatchObject({
      userId: account.id,
      policyVersion: base.body.version,
      guardianDocumentNumber: guardian.documentNumber,
      userAgent: 'Prueba HU-31',
    });
    expect(record.ip).toBeTruthy();
    const otherSchema = ctx.tenants.forSchema(schoolB.schemaName);
    expect(await otherSchema.consentRecord.count({ where: { userId: account.id } })).toBe(0);
    expect(
      await ctx.db.auditLog.findFirst({ where: { action: 'CONSENT_GIVEN', entityId: record.id } }),
    ).toMatchObject({ tenantId: schoolA.id, metadata: null });

    const profile = await ctx
      .api()
      .get('/me/student')
      .query({ userId: schoolB.admin.userId, id: otherId })
      .set('X-Tenant-Id', schoolB.id)
      .set('Authorization', authorization)
      .expect(200);

    expect(profile.body).toMatchObject({
      id,
      email,
      status: 'ALUMNI',
      birthDate: '2012-05-10',
      dataUpdatedAt: updated.toISOString(),
      freshness: 'GREEN',
      phone: null,
      address: null,
    });
    expect(profile.body).not.toHaveProperty('userId');
    expect(profile.headers['cache-control']).toBe('no-store');
    expect(
      await ctx.db.auditLog.findFirst({
        where: { actorUserId: account.id, action: 'STUDENT_PROFILE_VIEWED', entityId: id },
      }),
    ).toMatchObject({ tenantId: schoolA.id });

    const content = 'Política actualizada del colegio A.';
    await ctx
      .api()
      .put('/consents/policy')
      .set('Authorization', authorization)
      .send({ content })
      .expect(403);
    const newPolicy = await ctx
      .api()
      .put('/consents/policy')
      .set('Authorization', adminA)
      .set('X-Tenant-Id', schoolB.id)
      .send({ content })
      .expect(200);
    expect(newPolicy.body.content).toBe(content);
    expect(newPolicy.body.version).not.toBe(base.body.version);
    expect(newPolicy.body.isBaseText).toBe(false);
    expect(
      (await ctx.api().get('/consents/current-policy').set('Authorization', adminB).expect(200))
        .body.version,
    ).toBe(base.body.version);
    expect(
      (await ctx.api().get('/me').set('Authorization', authorization).expect(200)).body.mustConsent,
    ).toBe(true);
    expect((await ownRequest().expect(200)).body.mustConsent).toBe(true);
    await ctx.api().get('/me/student').set('Authorization', authorization).expect(403);
    expect((await records.findUniqueOrThrow({ where: { id: record.id } })).policyVersion).toBe(
      base.body.version,
    );
    await accept().send({ givenBy: 'GUARDIAN', guardian }).expect(201);
    await ctx.api().get('/me/student').set('Authorization', authorization).expect(200);
  });

  it('un egresado de A cambia su ocupación y la fila de B queda igual (HU-35)', async () => {
    const email = `ocupacion-${randomUUID()}@example.test`;
    const password = `Prueba-${randomUUID()}`;
    const account = await ctx.db.user.create({
      data: {
        email,
        status: 'ACTIVE',
        passwordHash: await ctx.app.get(PasswordHasher).hash(password),
        memberships: { create: { tenantId: schoolA.id, role: 'STUDENT' } },
      },
    });
    const dbA = ctx.tenants.forSchema(schoolA.schemaName);
    const dbB = ctx.tenants.forSchema(schoolB.schemaName);
    const idA = await createStudent(ctx, schoolA);
    const idB = await createStudent(ctx, schoolB);
    const data = { userId: account.id, status: 'ALUMNI' } as const;
    await dbA.student.update({ where: { id: idA }, data });
    // Mismo usuario en el schema de B: solo la membresía decide cuál se toca.
    await dbB.student.update({ where: { id: idB }, data });
    const authorization = await loginAs(ctx, { userId: account.id, email, password });
    const consent = vi
      .spyOn(ctx.app.get(ConsentsService), 'mustConsent')
      .mockResolvedValueOnce(false);
    try {
      await ctx
        .api()
        .put('/me/student/occupation')
        .set('Authorization', authorization)
        .set('X-Tenant-Id', schoolB.id)
        .send({ status: 'STUDYING', studyPlace: 'Universidad de A' })
        .expect(200);
    } finally {
      consent.mockRestore();
    }

    expect(await dbA.student.findUniqueOrThrow({ where: { id: idA } })).toMatchObject({
      occupationStatus: 'STUDYING',
      studyPlace: 'Universidad de A',
    });
    expect(await dbB.student.findUniqueOrThrow({ where: { id: idB } })).toMatchObject({
      occupationStatus: null,
      studyPlace: null,
    });
    expect(await dbB.dataChangeHistory.count({ where: { studentId: idB } })).toBe(0);
  });

  it('devuelve 404 para una cuenta de estudiante sin perfil en su colegio', async () => {
    const email = `sin-perfil-${randomUUID()}@example.test`;
    const password = `Prueba-${randomUUID()}`;
    const account = await ctx.db.user.create({
      data: {
        email,
        status: 'ACTIVE',
        passwordHash: await ctx.app.get(PasswordHasher).hash(password),
        memberships: { create: { tenantId: schoolA.id, role: 'STUDENT' } },
      },
    });
    const authorization = await loginAs(ctx, { userId: account.id, email, password });
    const profile = () => ctx.api().get('/me/student').set('Authorization', authorization);
    expect((await profile().expect(403)).body.code).toBe('CONSENT_REQUIRED');

    // Aislamos la condición del guard para ejercitar el 404 del endpoint sin borrar un perfil.
    const consent = vi
      .spyOn(ctx.app.get(ConsentsService), 'mustConsent')
      .mockResolvedValueOnce(false);
    try {
      expect((await profile().expect(404)).body.code).toBe('NOT_FOUND');
      expect(consent).toHaveBeenCalledWith(account.id);
    } finally {
      consent.mockRestore();
    }
  });

  it('exige sesión y rol STUDENT para consultar el perfil', async () => {
    await ctx.api().get('/me/student').expect(401);
    await ctx.api().get('/me/student').set('Authorization', adminA).expect(403);
  });
});

describe('Alta individual de un estudiante', () => {
  async function studentForm(): Promise<CreateStudentRequest> {
    const barrio = await ctx.db.neighborhood.findFirstOrThrow({ where: { isActive: true } });
    const id = randomUUID();
    return {
      documentTypeCode: 'TI',
      documentNumber: id.replaceAll('-', '').toUpperCase(),
      firstNames: 'Ana',
      lastNames: 'Pérez',
      birthDate: `${new Date().getUTCFullYear() - 15}-05-10`,
      genderCode: 'F',
      email: `alta-${id}@example.test`,
      localityId: barrio.localityId,
      neighborhoodId: barrio.id,
      gradeCode: '11',
      readyToGraduate: true,
    };
  }

  it('crea solo en el colegio del admin e invita después de confirmar', async () => {
    const form = await studentForm();
    let committedTenant: string | undefined;
    const send = vi.spyOn(ctx.app.get(MailService), 'send').mockImplementationOnce(async () => {
      const profile = await ctx.db.studentProfile.findUniqueOrThrow({
        where: { documentNumber: form.documentNumber },
      });
      committedTenant = profile.tenantId;
    });
    try {
      const { body } = await ctx
        .api()
        .post('/students')
        .set('Authorization', adminA)
        .set('X-Tenant-Id', schoolB.id)
        .send({
          ...form,
          documentNumber: ` .${form.documentNumber.toLowerCase()} `,
          email: ` ${form.email.toUpperCase()} `,
        })
        .expect(201);
      expect(body).toMatchObject({
        ...form,
        freshness: 'GREEN',
        status: 'ACTIVE',
        phone: null,
        address: null,
      });
      expect(body).not.toHaveProperty('userId');
      expect(committedTenant).toBe(schoolA.id);
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({ to: form.email, template: 'STUDENT_INVITATION' }),
      );
      await ctx.api().get(`/students/${body.id}`).set('Authorization', adminA).expect(200);
      await ctx.api().get(`/students/${body.id}`).set('Authorization', adminB).expect(404);
      expect(
        await ctx.db.auditLog.findFirst({
          where: { action: 'STUDENT_CREATED', entityId: body.id },
        }),
      ).toMatchObject({ tenantId: schoolA.id, actorUserId: schoolA.admin.userId });
      const duplicate = await ctx
        .api()
        .post('/students')
        .set('Authorization', adminB)
        .send(form)
        .expect(409);
      expect(duplicate.body).toMatchObject({ code: 'STUDENT_DOCUMENT_TAKEN' });
      expect(duplicate.body).not.toHaveProperty('tenantId');
    } finally {
      send.mockRestore();
    }
  });

  it.each([
    ['documentNumber', 'STUDENT_DOCUMENT_TAKEN'],
    ['email', 'EMAIL_TAKEN'],
  ] as const)(
    'devuelve 409 por %s si dos colegios pasan la revisión previa',
    async (field, code) => {
      const first = await studentForm();
      const second = { ...(await studentForm()), [field]: first[field] };
      const identity = ctx.app.get(StudentIdentityService);
      const isEmailTaken = identity.isEmailTaken.bind(identity);
      const checked = Promise.withResolvers<void>();
      let count = 0;
      const spy = vi.spyOn(identity, 'isEmailTaken').mockImplementation(async (email) => {
        const taken = await isEmailTaken(email);
        if (++count === 2) checked.resolve();
        await checked.promise;
        return taken;
      });
      try {
        const replies = await Promise.all([
          ctx.api().post('/students').set('Authorization', adminA).send(first),
          ctx.api().post('/students').set('Authorization', adminB).send(second),
        ]);
        expect(replies.map(({ status }) => status).sort()).toEqual([201, 409]);
        expect(replies.find(({ status }) => status === 409)?.body.code).toBe(code);
        expect(
          await ctx.db.user.count({ where: { email: { in: [first.email, second.email] } } }),
        ).toBe(1);
      } finally {
        spy.mockRestore();
      }
    },
  );

  it('revierte la identidad si el documento choca al escribir en el colegio', async () => {
    const form = await studentForm();
    const existing = await ctx.tenants.forSchema(schoolA.schemaName).student.findUniqueOrThrow({
      where: { id: studentsA[1] },
    });
    const { body } = await ctx
      .api()
      .post('/students')
      .set('Authorization', adminA)
      .send({ ...form, documentNumber: existing.documentNumber })
      .expect(409);
    expect(body.code).toBe('STUDENT_DOCUMENT_TAKEN');
    await expect(ctx.db.user.count({ where: { email: form.email } })).resolves.toBe(0);
    await expect(
      ctx.db.studentProfile.count({ where: { documentNumber: existing.documentNumber } }),
    ).resolves.toBe(0);
  });

  it('mantiene el 201 si falla el correo y permite reenviar la invitación', async () => {
    const form = await studentForm();
    const send = vi
      .spyOn(ctx.app.get(MailService), 'send')
      .mockRejectedValueOnce(new Error('proveedor no disponible'));
    try {
      const created = await ctx
        .api()
        .post('/students')
        .set('Authorization', adminA)
        .send(form)
        .expect(201);
      expect(
        await ctx.db.auditLog.findFirst({
          where: { action: 'MAIL_FAILED', correlationId: created.headers['x-correlation-id'] },
        }),
      ).toMatchObject({ metadata: { template: 'STUDENT_INVITATION' } });
      await ctx
        .api()
        .post(`/students/${created.body.id}/resend-invitation`)
        .set('Authorization', adminA)
        .expect(204);
      expect(send).toHaveBeenCalledTimes(2);
    } finally {
      send.mockRestore();
    }
  });

  it('exige un administrador institucional', async () => {
    const form = await studentForm();
    await ctx.api().post('/students').send(form).expect(401);
    await ctx
      .api()
      .post('/students')
      .set('Authorization', await loginAs(ctx, superAdmin))
      .send(form)
      .expect(403);
  });

  it.each([
    [{ gradeCode: '10' }, 'readyToGraduate'],
    [{ birthDate: '2012-02-30' }, 'birthDate'],
    [{ neighborhoodId: 32_767 }, 'neighborhoodId'],
    [{ tenantId: 'otro-colegio' }, 'tenantId'],
  ])('rechaza los datos inválidos en %s', async (change, field) => {
    const form = await studentForm();
    const { body } = await ctx
      .api()
      .post('/students')
      .set('Authorization', adminA)
      .send({ ...form, ...change })
      .expect(400);
    expect(body.code).toBe('VALIDATION_FAILED');
    expect(body.details).toEqual(expect.arrayContaining([expect.objectContaining({ field })]));
  });
});

describe('Política de consentimiento por colegio', () => {
  it('publica solo en el colegio del administrador que hace la petición', async () => {
    const policy = () => ctx.api().get('/consents/current-policy').set('Authorization', adminB);
    const before = await policy().expect(200);
    const content = 'Política de prueba publicada por el colegio A.';
    const updated = await ctx
      .api()
      .put('/consents/policy')
      .set('Authorization', adminA)
      .set('X-Tenant-Id', schoolB.id)
      .send({ content })
      .expect(200);
    expect(updated.body.content).toBe(content);
    expect((await policy().expect(200)).body).toEqual(before.body);
  });
});

describe('Notificaciones in-app', () => {
  it('un usuario de otro colegio no las ve ni puede marcarlas como leídas', async () => {
    const { notifications } = await seedNotifications();
    const forA = await ctx.api().get('/notifications').set('Authorization', adminA).expect(200);
    const forB = await ctx.api().get('/notifications').set('Authorization', adminB).expect(200);
    const idsA = forA.body.items.map((n: { id: string }) => n.id);
    expect(idsA).toContain(notifications.a);
    expect(idsA).not.toContain(notifications.b);
    expect(forB.body.items.map((n: { id: string }) => n.id)).not.toContain(notifications.a);

    // 404 y no 403: así B no puede adivinar qué ids existen en A.
    await ctx
      .api()
      .post(`/notifications/${notifications.a}/read`)
      .set('Authorization', adminB)
      .expect(404);
    const untouched = await ctx.db.notification.findUniqueOrThrow({
      where: { id: notifications.a },
    });
    expect(untouched.readAt).toBeNull();
  });
});

/** Crea una notificación para el admin de cada colegio y devuelve sus ids. */
async function seedNotifications() {
  const service = ctx.app.get(NotificationsService);
  const input = {
    type: 'IMPORT_FINISHED',
    title: 'Carga lista',
    body: 'Terminó la carga.',
  } as const;
  await service.notify(schoolA.admin.userId, { ...input, tenantId: schoolA.id });
  await service.notify(schoolB.admin.userId, { ...input, tenantId: schoolB.id });
  const [a, b] = await Promise.all([
    ctx.db.notification.findFirstOrThrow({ where: { userId: schoolA.admin.userId } }),
    ctx.db.notification.findFirstOrThrow({ where: { userId: schoolB.admin.userId } }),
  ]);
  return { notifications: { a: a.id, b: b.id } };
}

describe('Cargas masivas por colegio', () => {
  /** Deja un lote en el schema de un colegio, como lo haría `POST /imports`. */
  async function createBatch(school: TestSchool, fileName: string) {
    return ctx.tenants.forSchema(school.schemaName).importBatch.create({
      data: {
        fileName,
        fileSha256: 'a'.repeat(64),
        status: 'INVALID',
        totalRows: 1,
        errorCount: 1,
        uploadedByUserId: school.admin.userId,
        finishedAt: new Date(),
        errors: {
          create: { rowNumber: 2, column: 'grado', code: 'NOT_IN_CATALOG', message: 'Prueba' },
        },
      },
      select: { id: true },
    });
  }

  it('el lote de B responde 404 al admin de A (en detalle y en errors.xlsx) y no sale en su lista', async () => {
    const batchA = await createBatch(schoolA, 'aislamiento-a.csv');
    const batchB = await createBatch(schoolB, 'aislamiento-b.csv');

    for (const path of [`/imports/${batchB.id}`, `/imports/${batchB.id}/errors.xlsx`]) {
      const response = await ctx.api().get(path).set('Authorization', adminA).expect(404);
      expect(response.body).toMatchObject({ code: 'NOT_FOUND' });
    }
    // Mandar el colegio B por cabecera tampoco cambia de colegio.
    await ctx
      .api()
      .get(`/imports/${batchB.id}`)
      .set('Authorization', adminA)
      .set('X-Tenant-Id', schoolB.id)
      .expect(404);

    const listA = await ctx.api().get('/imports').set('Authorization', adminA).expect(200);
    const idsA = listA.body.items.map((item: { id: string }) => item.id);
    expect(idsA).toContain(batchA.id);
    expect(idsA).not.toContain(batchB.id);

    // Y el mismo lote sí existe para su propio colegio.
    const own = await ctx
      .api()
      .get(`/imports/${batchB.id}`)
      .set('Authorization', adminB)
      .expect(200);
    expect(own.body.fileName).toBe('aislamiento-b.csv');
  });

  it('buscar o filtrar el historial no trae lotes de otro colegio', async () => {
    const batchB = await createBatch(schoolB, 'busqueda-solo-b.csv');

    const search = await ctx
      .api()
      .get('/imports?search=busqueda-solo-b&status=INVALID')
      .set('Authorization', adminA)
      .expect(200);
    expect(search.body.items.map((item: { id: string }) => item.id)).not.toContain(batchB.id);
    expect(search.body.total).toBe(0);

    const own = await ctx
      .api()
      .get('/imports?search=busqueda-solo-b')
      .set('Authorization', adminB)
      .expect(200);
    expect(own.body.items.map((item: { id: string }) => item.id)).toEqual([batchB.id]);
    expect(own.body.items[0].uploadedByEmail).toBe(schoolB.admin.email);
  });

  it('el admin de A no puede confirmar el lote de B: 404 y el lote sigue VALID con sus filas', async () => {
    const batchB = await ctx.tenants.forSchema(schoolB.schemaName).importBatch.create({
      data: {
        fileName: 'confirmar-b.csv',
        fileSha256: 'b'.repeat(64),
        status: 'VALID',
        totalRows: 1,
        newCount: 1,
        uploadedByUserId: schoolB.admin.userId,
        finishedAt: new Date(),
        rows: {
          create: {
            rowNumber: 2,
            action: 'CREATE',
            data: { documentNumber: 'AISLAMIENTO1', email: 'aislamiento-confirmar@example.test' },
          },
        },
      },
      select: { id: true },
    });

    const response = await ctx
      .api()
      .post(`/imports/${batchB.id}/confirm`)
      .set('Authorization', adminA)
      .set('X-Tenant-Id', schoolB.id)
      .expect(404);
    expect(response.body).toMatchObject({ code: 'NOT_FOUND' });

    const stored = await ctx.tenants
      .forSchema(schoolB.schemaName)
      .importBatch.findUniqueOrThrow({ where: { id: batchB.id }, include: { rows: true } });
    expect(stored.status).toBe('VALID');
    expect(stored.rows).toHaveLength(1);
  });

  it('el admin de A no puede reintentar la carga de B: 404 y el lote sigue FAILED', async () => {
    const db = ctx.tenants.forSchema(schoolB.schemaName);
    const batchB = await db.importBatch.create({
      data: {
        fileName: 'reintentar-carga-b.csv',
        fileSha256: 'd'.repeat(64),
        status: 'FAILED',
        failureReason: 'WORKER_ERROR',
        totalRows: 1,
        newCount: 1,
        uploadedByUserId: schoolB.admin.userId,
        finishedAt: new Date(),
      },
      select: { id: true },
    });

    const response = await ctx
      .api()
      .post(`/imports/${batchB.id}/retry`)
      .set('Authorization', adminA)
      .set('X-Tenant-Id', schoolB.id)
      .expect(404);
    expect(response.body).toMatchObject({ code: 'NOT_FOUND' });
    expect(await db.importBatch.findUniqueOrThrow({ where: { id: batchB.id } })).toMatchObject({
      status: 'FAILED',
      failureReason: 'WORKER_ERROR',
    });
  });

  it('el admin de A no puede reintentar las invitaciones de un lote de B: 404', async () => {
    const db = ctx.tenants.forSchema(schoolB.schemaName);
    const batchB = await db.importBatch.create({
      data: {
        fileName: 'reintentar-b.csv',
        fileSha256: 'c'.repeat(64),
        status: 'IMPORTED',
        totalRows: 1,
        uploadedByUserId: schoolB.admin.userId,
        finishedAt: new Date(),
        invitations: { create: { userId: schoolB.admin.userId, status: 'FAILED' } },
      },
      select: { id: true },
    });

    const response = await ctx
      .api()
      .post(`/imports/${batchB.id}/invitations/retry`)
      .set('Authorization', adminA)
      .set('X-Tenant-Id', schoolB.id)
      .expect(404);
    expect(response.body).toMatchObject({ code: 'NOT_FOUND' });
    expect(
      await db.importInvitation.findFirstOrThrow({ where: { batchId: batchB.id } }),
    ).toMatchObject({ status: 'FAILED', attempts: 1 });
  });
});

it('HU-46: el admin de A no puede recordar la campaña Graduados de B', async () => {
  const graduates = await ctx.tenants.forSchema(schoolB.schemaName).campaign.findFirstOrThrow({
    where: { systemKey: 'GRADUATES' },
  });
  await ctx
    .api()
    .post(`/campaigns/INSTITUTIONAL/${graduates.id}/remind`)
    .set('Authorization', adminA)
    .expect(404);
});

describe('Gestión de campañas (HU-43)', () => {
  const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
  const payload = () => ({
    title: 'Campaña de prueba',
    description: 'Actualiza tu correo.',
    startsAt: future(2),
    endsAt: future(3),
    status: CampaignStatus.DRAFT,
    fieldsToUpdate: ['email'],
    emailMessage: 'Gracias.',
  });

  it('aísla el alta, la consulta, la lista y la edición institucional por colegio', async () => {
    const input = payload();
    const created = await ctx
      .api()
      .post('/campaigns')
      .set('Authorization', adminA)
      .send(input)
      .expect(201);
    expect(created.body).toMatchObject({ ...input, origin: 'INSTITUTIONAL', imageUrl: null });
    const url = `/campaigns/${created.body.id}`;
    await ctx.api().get(url).set('Authorization', adminB).expect(404);
    await ctx
      .api()
      .patch(url)
      .set('Authorization', adminB)
      .send({ title: 'Otro colegio' })
      .expect(404);
    // Ni siquiera descartarla (HU-107): la campaña de A sigue ahí.
    await ctx.api().delete(url).set('Authorization', adminB).expect(404);
    await ctx.api().get(url).set('Authorization', adminA).expect(200);
    const patch = await ctx
      .api()
      .patch(url)
      .set('Authorization', adminA)
      .send({ status: 'ACTIVE' })
      .expect(200);
    expect(patch.body.status).toBe('ACTIVE');
    const other = await ctx
      .api()
      .get('/campaigns?search=prueba')
      .set('Authorization', adminB)
      .expect(200);
    expect(other.body).toMatchObject({ items: [], total: 0 });
    const own = await ctx
      .api()
      .get('/campaigns?search=prueba&pageSize=1')
      .set('Authorization', adminA)
      .expect(200);
    expect(own.body).toMatchObject({ items: [{ id: created.body.id }], total: 1, pageSize: 1 });
    for (const [sort, firstTitle] of [
      ['title', input.title],
      ['-title', 'Graduados'],
    ]) {
      const sorted = await ctx
        .api()
        .get('/campaigns')
        .query({ pageSize: 1, sort })
        .set('Authorization', adminA)
        .expect(200);
      expect(sorted.body).toMatchObject({ items: [{ title: firstTitle }], total: 2 });
    }
    const logs = await ctx.db.auditLog.findMany({
      where: { entityId: created.body.id, tenantId: schoolA.id },
    });
    expect(logs.map((log) => log.action)).toEqual(
      expect.arrayContaining(['CAMPAIGN_CREATED', 'CAMPAIGN_UPDATED']),
    );
  });

  it('protege Graduados y audita el intento de cambiar un campo protegido', async () => {
    const db = ctx.tenants.forSchema(schoolA.schemaName);
    const graduates = await db.campaign.findFirstOrThrow({ where: { isSystemCampaign: true } });
    const url = `/campaigns/${graduates.id}`;
    const denied = await ctx
      .api()
      .patch(url)
      .set('Authorization', adminA)
      .send({ endsAt: null })
      .expect(409);
    expect(denied.body.code).toBe('SYSTEM_CAMPAIGN_LOCKED');
    expect(
      await ctx.db.auditLog.findFirst({ where: { entityId: graduates.id, tenantId: schoolA.id } }),
    ).toMatchObject({ action: 'CAMPAIGN_UPDATED', metadata: { reason: 'SYSTEM_CAMPAIGN_LOCKED' } });
    const edited = await ctx
      .api()
      .patch(url)
      .set('Authorization', adminA)
      .send({ title: 'Graduados del colegio' })
      .expect(200);
    expect(edited.body).toMatchObject({
      title: 'Graduados del colegio',
      endsAt: null,
      isSystemCampaign: true,
    });
  });

  it('no deja a un admin cambiar la imagen de una campaña de otro colegio (HU-76)', async () => {
    const created = await ctx
      .api()
      .post('/campaigns')
      .set('Authorization', adminA)
      .send(payload())
      .expect(201);
    const image = await sharp({
      create: { width: 8, height: 8, channels: 3, background: '#cc3366' },
    })
      .png()
      .toBuffer();
    const response = await ctx
      .api()
      .put(`/campaigns/${created.body.id}/image`)
      .set('Authorization', adminB)
      .attach('image', image, { filename: 'a.png' })
      .expect(404);
    expect(response.body.code).toBe('NOT_FOUND');
    const stored = await ctx.tenants
      .forSchema(schoolA.schemaName)
      .campaign.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(stored.imageKey).toBeNull();
  });

  it('el logo que sube el admin de A no lo ve ni lo cambia B (HU-26)', async () => {
    const image = await sharp({
      create: { width: 8, height: 8, channels: 3, background: '#33cc66' },
    })
      .png()
      .toBuffer();
    await ctx
      .api()
      .put('/school/logo')
      .set('Authorization', adminA)
      .attach('image', image, { filename: 'logo.png' })
      .expect(200);
    const ofB = await ctx.api().get('/school/logo').set('Authorization', adminB).expect(200);
    expect(ofB.body.logoUrl).toBeNull();
    const stored = await ctx.db.tenant.findUniqueOrThrow({ where: { id: schoolB.id } });
    expect(stored.logoKey).toBeNull();
  });

  it('en una distrital, cada colegio ve solo sus propios estudiantes y conteos', async () => {
    const campaign = await ctx.db.districtCampaign.create({
      data: {
        title: 'Distrital para A y B',
        description: 'Aislamiento',
        status: 'ACTIVE',
        scope: 'TENANTS',
        scopeTenantIds: [schoolA.id, schoolB.id],
        startsAt: new Date(Date.now() - 86_400_000),
        endsAt: new Date(Date.now() + 86_400_000),
        fieldsToUpdate: ['phone'],
        emailMessage: 'Gracias',
        createdByUserId: superAdmin.userId,
      },
    });
    try {
      const url = `/school/district-campaigns/${campaign.id}/follow-up`;
      for (const [auth, school] of [
        [adminA, schoolA],
        [adminB, schoolB],
      ] as const) {
        const { body } = await ctx
          .api()
          .get(`${url}?pageSize=100`)
          .set('Authorization', auth)
          .expect(200);
        // Otras pruebas de la suite agregan estudiantes, así que comparamos con
        // lo que hay hoy en el schema de ese colegio (los inactivos no cuentan).
        const own = await ctx.tenants.forSchema(school.schemaName).student.findMany({
          where: { status: { not: StudentStatus.INACTIVE } },
          select: { id: true },
        });
        const ids = body.students.items.map((s: { studentId: string }) => s.studentId);
        expect(ids.sort()).toEqual(own.map((s) => s.id).sort());
        expect(body.eligible).toBe(own.length);
      }
    } finally {
      await ctx.db.districtCampaign.delete({ where: { id: campaign.id } });
    }
  });

  it('restringe el CRUD distrital al superadmin y bloquea criterios y alcance al iniciar', async () => {
    const token = await loginAs(ctx, superAdmin);
    await ctx.api().get('/district-campaigns').set('Authorization', adminA).expect(403);
    const result = await ctx
      .api()
      .post('/district-campaigns')
      .set('Authorization', token)
      .send({ ...payload(), scope: 'LOCALITIES', scopeLocalityIds: [1] })
      .expect(201);
    const url = `/district-campaigns/${result.body.id}`;
    expect(result.body).toMatchObject({
      origin: 'DISTRICT',
      scope: 'LOCALITIES',
      scopeLocalityIds: [1],
    });
    await ctx.api().get(url).set('Authorization', token).expect(200);
    await ctx.db.districtCampaign.update({
      where: { id: result.body.id },
      data: { startsAt: future(-1), status: 'ACTIVE' },
    });
    for (const fields of [{ scope: 'ALL' }, { criteria: { grades: ['11'] } }]) {
      const response = await ctx
        .api()
        .patch(url)
        .set('Authorization', token)
        .send(fields)
        .expect(409);
      expect(response.body.code).toBe('CAMPAIGN_ALREADY_STARTED');
    }
  });

  it('serializa un alta y una reapertura concurrentes con 19 abiertas en el colegio', async () => {
    const db = ctx.tenants.forSchema(schoolB.schemaName);
    const data = { ...payload(), createdByUserId: schoolB.admin.userId };
    await db.campaign.createMany({ data: Array.from({ length: 19 }, () => data) });
    const closed = await db.campaign.create({ data: { ...data, status: 'CLOSED' } });
    const expired = await db.campaign.create({
      data: { ...data, startsAt: future(-3), endsAt: future(-2), status: 'ACTIVE' },
    });
    const expiredDetail = await ctx
      .api()
      .get(`/campaigns/${expired.id}`)
      .set('Authorization', adminB)
      .expect(200);
    expect(expiredDetail.body.status).toBe('CLOSED');
    const [created, reopened] = await Promise.all([
      ctx.api().post('/campaigns').set('Authorization', adminB).send(payload()),
      ctx
        .api()
        .patch(`/campaigns/${closed.id}`)
        .set('Authorization', adminB)
        .send({ endsAt: future(4) }),
    ]);
    expect([created.status, reopened.status].sort()).toEqual([
      created.status === 201 ? 201 : 200,
      409,
    ]);
    expect((created.status === 409 ? created : reopened).body.code).toBe('CAMPAIGN_LIMIT_REACHED');
    expect(
      await db.campaign.count({
        where: {
          isSystemCampaign: false,
          status: { in: ['DRAFT', 'ACTIVE'] },
          endsAt: { gte: new Date() },
        },
      }),
    ).toBe(20);
  });
});

describe('Datos del colegio para el estudiante (HU-89)', () => {
  it('un estudiante de A recibe los datos de A aunque pida el colegio B', async () => {
    const password = `Prueba-${randomUUID()}`;
    const email = `colegio-${randomUUID()}@example.test`;
    const account = await ctx.db.user.create({
      data: {
        email,
        status: 'ACTIVE',
        passwordHash: await ctx.app.get(PasswordHasher).hash(password),
        memberships: { create: { tenantId: schoolA.id, role: 'STUDENT' } },
      },
    });
    const id = await createStudent(ctx, schoolA);
    await ctx.tenants.forSchema(schoolA.schemaName).student.update({
      where: { id },
      data: { userId: account.id },
    });
    const authorization = await loginAs(ctx, { userId: account.id, email, password });
    await ctx
      .api()
      .post('/consents')
      .set('Authorization', authorization)
      .send({
        givenBy: 'GUARDIAN',
        guardian: {
          fullName: 'Acudiente de prueba',
          documentTypeCode: 'CC',
          documentNumber: '123FAKE',
          relationship: 'Madre',
        },
      })
      .expect(201);
    const get = () => ctx.api().get('/school').set('Authorization', authorization);

    expect((await get().expect(200)).body.name).toBe(schoolA.name);
    // La ruta no lee parámetros: `tenantId` se ignora (200, no 400).
    const withQuery = await get().query({ tenantId: schoolB.id }).expect(200);
    expect(withQuery.body.name).toBe(schoolA.name);
    // La cabecera solo se mira para el superadmin; la de un estudiante se ignora.
    const withHeader = await get().set('X-Tenant-Id', schoolB.id).expect(200);
    expect(withHeader.body.name).toBe(schoolA.name);
  });
});

describe('Contacto del colegio que edita el admin (HU-99)', () => {
  it('lo que guarda el admin de A no toca al colegio B aunque lo pida', async () => {
    const before = await ctx.db.tenant.findUniqueOrThrow({ where: { id: schoolB.id } });
    // La ruta no recibe ids: `tenantId` en la URL se ignora y la cabecera no le sirve a un admin.
    const response = await ctx
      .api()
      .patch('/school')
      .query({ tenantId: schoolB.id })
      .set('Authorization', adminA)
      .set('X-Tenant-Id', schoolB.id)
      .send({ address: 'Calle de A # 1-1' })
      .expect(200);

    expect(response.body.name).toBe(schoolA.name);
    const after = await ctx.db.tenant.findUniqueOrThrow({ where: { id: schoolB.id } });
    expect(after.address).toBe(before.address);
  });
});

describe('Documento de una campaña (HU-114)', () => {
  it('el admin de B no lo ve, no lo cambia ni lo quita aunque conozca el id', async () => {
    const { id } = await ctx.tenants.forSchema(schoolA.schemaName).campaign.create({
      data: {
        title: 'Con documento',
        createdByUserId: randomUUID(),
        description: 'x',
        emailMessage: 'x',
        status: 'ACTIVE',
        startsAt: new Date(),
        endsAt: new Date(Date.now() + 86_400_000),
        fieldsToUpdate: ['phone'],
        document: {
          name: 'Permiso',
          instructions: '',
          mustReturn: true,
          dueDate: null,
          fileKey: `documents/${schoolA.id}/${randomUUID()}.pdf`,
        },
      },
    });
    const as = (method: 'get' | 'put' | 'delete', path = '') =>
      ctx.api()[method](`/campaigns/${id}/document${path}`).set('Authorization', adminB);

    await as('get', '/file').expect(404);
    await as('get', '/submissions').expect(404);
    await as('put').field({ name: 'Otro', mustReturn: 'false' }).expect(404);
    await as('delete').expect(404);
  });
});
