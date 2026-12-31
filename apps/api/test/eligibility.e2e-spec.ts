import { randomInt, randomUUID } from 'node:crypto';
import {
  CampaignOrigin,
  EnrollmentStatus,
  StudentStatus,
  type EligibilityCriteria,
} from '@nexoedu/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runWithRequestContext } from '../src/common/context/request-context';
import { EligibilityService } from '../src/modules/campaigns/eligibility.service';
import { closeTestApp, createTestApp, type TestApp } from './helpers/app';
import { cleanUp } from './helpers/db';
import {
  createSchoolWithAdmin,
  createSuperAdmin,
  loginAs,
  type TestAccount,
  type TestSchool,
} from './helpers/fixtures';

/**
 * Elegibilidad de campañas (HU-42) contra Postgres real: dos colegios en
 * localidades distintas, campañas institucionales en cada uno y distritales
 * con cada tipo de alcance.
 */

let ctx: TestApp;
let eligibility: EligibilityService;
let superAdmin: TestAccount;
let schoolA: TestSchool;
let schoolB: TestSchool;
let localityA: number;
let localityB: number;
const districtIds: string[] = [];

const DAY = 24 * 60 * 60 * 1000;
// Se fija después de crear los colegios: Graduados empieza en el momento en
// que se provisiona el colegio, y no puede quedar "programada".
let now: Date;

/** Fecha de nacimiento para alguien que cumplió `years` hace un mes. */
function bornYearsAgo(years: number): Date {
  const date = new Date(now.getTime() - 30 * DAY);
  date.setUTCFullYear(date.getUTCFullYear() - years);
  return new Date(date.toISOString().slice(0, 10));
}

/** Ejecuta como si fuera una petición del colegio dado. */
function asSchool<T>(school: TestSchool, callback: () => T): T {
  return runWithRequestContext(
    {
      correlationId: randomUUID(),
      ip: '127.0.0.1',
      tenant: { id: school.id, schemaName: school.schemaName, accessMode: 'NORMAL' },
    },
    callback,
  );
}

interface StudentData {
  gradeCode: string;
  age: number;
  status?: StudentStatus;
  readyToGraduate?: boolean;
}

/** Inserta un estudiante ficticio que vive en la localidad de su colegio. */
async function addStudent(school: TestSchool, locality: number, data: StudentData) {
  const neighborhood = await ctx.db.neighborhood.findFirstOrThrow({
    where: { localityId: locality, isActive: true },
  });
  const student = await ctx.tenants.forSchema(school.schemaName).student.create({
    data: {
      userId: randomUUID(),
      documentTypeCode: 'TI',
      documentNumber: String(randomInt(1_000_000_000, 9_999_999_999)),
      firstNames: 'Estudiante',
      lastNames: `Grado ${data.gradeCode}`,
      birthDate: bornYearsAgo(data.age),
      genderCode: 'F',
      email: `elig-${randomUUID().slice(0, 8)}@example.test`,
      localityId: locality,
      neighborhoodId: neighborhood.id,
      gradeCode: data.gradeCode,
      status: data.status ?? StudentStatus.ACTIVE,
      readyToGraduate: data.readyToGraduate ?? false,
    },
    select: { id: true },
  });
  return student.id;
}

interface CampaignData {
  title: string;
  status?: 'DRAFT' | 'ACTIVE';
  startsAt?: Date;
  endsAt?: Date;
  criteria?: EligibilityCriteria;
}

/** Columnas de criterios como las guarda la base. */
function criteriaColumns(criteria: EligibilityCriteria = {}) {
  return {
    criteriaGrades: criteria.grades ?? [],
    criteriaStatuses: criteria.statuses ?? [],
    criteriaGenderCodes: criteria.genderCodes ?? [],
    criteriaLocalityIds: criteria.localityIds ?? [],
    criteriaNeighborhoodIds: criteria.neighborhoodIds ?? [],
    criteriaMinAge: criteria.minAge ?? null,
    criteriaMaxAge: criteria.maxAge ?? null,
    criteriaReadyToGraduate: criteria.readyToGraduate ?? null,
  };
}

/** Datos comunes de una campaña abierta hoy (salvo que se cambien las fechas). */
function campaignBase(data: CampaignData) {
  return {
    title: data.title,
    description: 'Campaña de prueba',
    status: data.status ?? 'ACTIVE',
    startsAt: data.startsAt ?? new Date(now.getTime() - DAY),
    endsAt: data.endsAt ?? new Date(now.getTime() + 10 * DAY),
    fieldsToUpdate: ['phone'],
    emailMessage: 'Gracias',
    createdByUserId: superAdmin.userId,
    ...criteriaColumns(data.criteria),
  };
}

async function addInstitutional(school: TestSchool, data: CampaignData) {
  const db = ctx.tenants.forSchema(school.schemaName);
  const campaign = await db.campaign.create({ data: campaignBase(data), select: { id: true } });
  return campaign.id;
}

async function addDistrict(
  data: CampaignData & {
    scope: 'ALL' | 'LOCALITIES' | 'TENANTS';
    localities?: number[];
    tenants?: string[];
  },
) {
  const campaign = await ctx.db.districtCampaign.create({
    data: {
      ...campaignBase(data),
      scope: data.scope,
      scopeLocalityIds: data.localities ?? [],
      scopeTenantIds: data.tenants ?? [],
    },
    select: { id: true },
  });
  districtIds.push(campaign.id);
  return campaign.id;
}

/** Títulos de las campañas que ve un estudiante, en el orden de la respuesta. */
async function titlesFor(school: TestSchool, studentId: string) {
  const campaigns = await asSchool(school, () => eligibility.listEligibleCampaigns(studentId, now));
  return campaigns.map((c) => c.title);
}

// Estudiantes y campañas de los dos colegios.
let senior: string;
let ninth: string;
let alumnus: string;
let studentB: string;
let olderThan16: string;
let onlyNinth: string;

beforeAll(async () => {
  ctx = await createTestApp();
  eligibility = ctx.app.get(EligibilityService);
  superAdmin = await createSuperAdmin(ctx);
  const sa = await loginAs(ctx, superAdmin);
  [schoolA, schoolB] = await Promise.all([
    createSchoolWithAdmin(ctx, sa, 'A'),
    createSchoolWithAdmin(ctx, sa, 'B'),
  ]);
  now = new Date();

  // Los dos colegios nacen en el mismo barrio; B se pasa a otra localidad
  // para probar el alcance distrital por localidad.
  const tenantA = await ctx.db.tenant.findUniqueOrThrow({
    where: { id: schoolA.id },
    include: { neighborhood: true },
  });
  localityA = tenantA.neighborhood.localityId;
  const otherNeighborhood = await ctx.db.neighborhood.findFirstOrThrow({
    where: { localityId: { not: localityA }, isActive: true },
  });
  localityB = otherNeighborhood.localityId;
  await ctx.db.tenant.update({
    where: { id: schoolB.id },
    data: { neighborhoodId: otherNeighborhood.id },
  });

  senior = await addStudent(schoolA, localityA, {
    gradeCode: '11',
    age: 17,
    readyToGraduate: true,
  });
  ninth = await addStudent(schoolA, localityA, { gradeCode: '9', age: 14 });
  alumnus = await addStudent(schoolA, localityA, {
    gradeCode: '11',
    age: 19,
    status: StudentStatus.ALUMNI,
  });
  studentB = await addStudent(schoolB, localityB, { gradeCode: '9', age: 14 });

  onlyNinth = await addInstitutional(schoolA, {
    title: 'A solo noveno',
    criteria: { grades: ['9'] },
  });
  olderThan16 = await addInstitutional(schoolA, {
    title: 'A mayores de 16',
    criteria: { minAge: 16 },
  });
  await addInstitutional(schoolA, { title: 'A borrador', status: 'DRAFT' });
  await addInstitutional(schoolA, {
    title: 'A cerrada',
    startsAt: new Date(now.getTime() - 10 * DAY),
    endsAt: new Date(now.getTime() - DAY),
  });
  await addInstitutional(schoolA, {
    title: 'A programada',
    startsAt: new Date(now.getTime() + DAY),
  });
  await addInstitutional(schoolB, { title: 'B institucional' });

  await addDistrict({ title: 'D todo el distrito', scope: 'ALL' });
  await addDistrict({ title: 'D localidad de A', scope: 'LOCALITIES', localities: [localityA] });
  await addDistrict({ title: 'D localidad de B', scope: 'LOCALITIES', localities: [localityB] });
  await addDistrict({ title: 'D solo B', scope: 'TENANTS', tenants: [schoolB.id] });
  await addDistrict({
    title: 'D grado 11 de A',
    scope: 'TENANTS',
    tenants: [schoolA.id],
    criteria: { grades: ['11'], statuses: [StudentStatus.ACTIVE] },
  });
  await addDistrict({ title: 'D borrador', scope: 'ALL', status: 'DRAFT' });
}, 120_000);

afterAll(async () => {
  try {
    if (ctx) {
      await ctx.db.districtCampaign.deleteMany({ where: { id: { in: districtIds } } });
      await cleanUp(
        ctx,
        [schoolA?.id, schoolB?.id].filter(Boolean),
        [superAdmin?.userId].filter(Boolean),
      );
    }
  } finally {
    await closeTestApp(ctx);
  }
}, 60_000);

describe('Campañas que ve cada estudiante (una sola consulta)', () => {
  it('grado 11 por graduarse: Graduados primero, luego las que cumple', async () => {
    const titles = await titlesFor(schoolA, senior);
    expect(titles[0]).toBe('Graduados');
    expect([...titles].sort()).toEqual(
      [
        'Graduados',
        'A mayores de 16',
        'D todo el distrito',
        'D localidad de A',
        'D grado 11 de A',
      ].sort(),
    );
  });

  it('grado 9: no ve Graduados ni lo de grado 11 ni lo de mayores', async () => {
    const titles = await titlesFor(schoolA, ninth);
    expect([...titles].sort()).toEqual(
      ['A solo noveno', 'D localidad de A', 'D todo el distrito'].sort(),
    );
  });

  it('un egresado no entra en una campaña que pide estudiantes activos', async () => {
    const titles = await titlesFor(schoolA, alumnus);
    expect([...titles].sort()).toEqual(
      ['A mayores de 16', 'D localidad de A', 'D todo el distrito'].sort(),
    );
  });

  it('un inactivo no ve ninguna campaña ni cuenta como elegible', async () => {
    const before = await asSchool(schoolA, () => eligibility.countEligible({}));
    const inactive = await addStudent(schoolA, localityA, {
      gradeCode: '9',
      age: 14,
      status: StudentStatus.INACTIVE,
    });
    expect(await titlesFor(schoolA, inactive)).toEqual([]);
    expect(await asSchool(schoolA, () => eligibility.countEligible({}))).toBe(before);
    expect(
      await asSchool(schoolA, () =>
        eligibility.listEligibleStudentIds({ statuses: [StudentStatus.INACTIVE] }),
      ),
    ).toEqual([]);
  });

  it('borradores, cerradas y programadas no salen', async () => {
    const titles = [...(await titlesFor(schoolA, senior)), ...(await titlesFor(schoolA, ninth))];
    for (const hidden of ['A borrador', 'A cerrada', 'A programada', 'D borrador']) {
      expect(titles).not.toContain(hidden);
    }
  });

  it('el alcance distrital por localidad y por lista de colegios respeta el colegio', async () => {
    const titles = await titlesFor(schoolB, studentB);
    expect([...titles].sort()).toEqual(
      ['B institucional', 'D localidad de B', 'D solo B', 'D todo el distrito'].sort(),
    );
  });

  it('trae el estado de la inscripción de cada origen', async () => {
    const db = ctx.tenants.forSchema(schoolA.schemaName);
    const graduates = await db.campaign.findFirstOrThrow({ where: { systemKey: 'GRADUATES' } });
    const [allDistrict] = districtIds;
    await db.campaignEnrollment.createMany({
      data: [
        {
          studentId: senior,
          campaignOrigin: CampaignOrigin.INSTITUTIONAL,
          campaignId: graduates.id,
          status: EnrollmentStatus.ENROLLED,
        },
        {
          studentId: senior,
          campaignOrigin: CampaignOrigin.DISTRICT,
          campaignId: allDistrict!,
          status: EnrollmentStatus.UPDATED,
        },
      ],
    });
    const campaigns = await asSchool(schoolA, () => eligibility.listEligibleCampaigns(senior, now));
    const byTitle = Object.fromEntries(campaigns.map((c) => [c.title, c]));
    expect(byTitle['Graduados']).toMatchObject({
      origin: 'INSTITUTIONAL',
      isSystemCampaign: true,
      endsAt: null,
      enrollmentStatus: 'ENROLLED',
    });
    expect(byTitle['D todo el distrito']).toMatchObject({
      origin: 'DISTRICT',
      isSystemCampaign: false,
      enrollmentStatus: 'UPDATED',
    });
    expect(byTitle['A mayores de 16']?.enrollmentStatus).toBeNull();
  });

  it('el género filtra igual en Mis campañas y en el conteo, institucional y distrital', async () => {
    // Todos los estudiantes de estas pruebas son de género femenino.
    await addInstitutional(schoolA, { title: 'A solo hombres', criteria: { genderCodes: ['M'] } });
    await addInstitutional(schoolA, { title: 'A solo mujeres', criteria: { genderCodes: ['F'] } });
    await addDistrict({
      title: 'D solo mujeres de A',
      scope: 'TENANTS',
      tenants: [schoolA.id],
      criteria: { genderCodes: ['F'] },
    });

    const titles = await titlesFor(schoolA, ninth);
    expect(titles).toEqual(expect.arrayContaining(['A solo mujeres', 'D solo mujeres de A']));
    expect(titles).not.toContain('A solo hombres');
    expect(await asSchool(schoolA, () => eligibility.countEligible({ genderCodes: ['M'] }))).toBe(
      0,
    );
  });

  it('un id que no es de un estudiante del colegio no devuelve campañas', async () => {
    expect(await titlesFor(schoolA, studentB)).toEqual([]);
    expect(await titlesFor(schoolA, randomUUID())).toEqual([]);
  });

  it('responde en menos de 200 ms con pocos datos (la medición real va con los datos demo)', async () => {
    const start = performance.now();
    await titlesFor(schoolA, senior);
    expect(performance.now() - start).toBeLessThan(200);
  });
});

describe('Conteo e ids de elegibles por colegio', () => {
  it('cuentan lo mismo que la lista por estudiante', async () => {
    const db = ctx.tenants.forSchema(schoolA.schemaName);
    const students = [senior, ninth, alumnus];
    for (const campaignId of [onlyNinth, olderThan16]) {
      const campaign = await db.campaign.findUniqueOrThrow({ where: { id: campaignId } });
      const criteria: EligibilityCriteria = {
        grades: campaign.criteriaGrades,
        minAge: campaign.criteriaMinAge ?? undefined,
      };
      const seeing: string[] = [];
      for (const id of students) {
        const titles = await titlesFor(schoolA, id);
        if (titles.includes(campaign.title)) seeing.push(id);
      }
      const ids = await asSchool(schoolA, () => eligibility.listEligibleStudentIds(criteria));
      const count = await asSchool(schoolA, () => eligibility.countEligible(criteria));
      expect(ids).toEqual([...seeing].sort());
      expect(count).toBe(seeing.length);
    }
  });

  it('Graduados cuenta solo grado 11 activo y por graduarse', async () => {
    const graduates = {
      grades: ['11'],
      statuses: [StudentStatus.ACTIVE],
      readyToGraduate: true,
    };
    const ids = await asSchool(schoolA, () => eligibility.listEligibleStudentIds(graduates));
    expect(ids).toEqual([senior]);
  });

  it('una distrital cuenta cada colegio por separado con su schema', async () => {
    const criteria = { grades: ['9'] };
    expect(await eligibility.countEligible(criteria, schoolA.schemaName)).toBe(1);
    expect(await eligibility.listEligibleStudentIds(criteria, schoolB.schemaName)).toEqual([
      studentB,
    ]);
  });
});
