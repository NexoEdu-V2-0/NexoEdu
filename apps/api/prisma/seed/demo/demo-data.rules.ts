/**
 * Generación de los datos demo (HU-09): funciones puras que arman en memoria los
 * colegios, personas, consentimientos y campañas. No tocan la base.
 *
 * Con la misma semilla salen siempre las mismas personas e ids. Solo las fechas se
 * calculan a partir de "hoy". Por eso ningún llamado a faker puede depender de la
 * fecha: si dependiera, un día distinto correría toda la secuencia.
 */
import { fakerES as faker } from '@faker-js/faker';
import {
  CAMPAIGN_FIELDS_TO_UPDATE,
  type CampaignFieldToUpdate,
  type CampaignOrigin,
  type EnrollmentStatus,
  type OccupationStatus,
  type StudentStatus,
} from '@nexoedu/shared';
import { isMinorOn } from '../../../src/core/auth/activation.rules';

export const DEMO_EMAIL_DOMAIN = '@demo.nexoedu.test';
export const DEMO_SLUG_PREFIX = 'demo-';
export const DEMO_DISTRICT_CAMPAIGN_ID = '99900000-0000-4000-8000-000000000001';
export const STUDENTS_PER_SCHOOL = 200;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Rangos de "días desde la última actualización". Quedan lejos de los cortes del
 * semáforo (90 y 180, ver freshness en shared) para que nadie cambie de color entre
 * que se corre el seed y el día de la demo.
 */
const FRESHNESS_RANGES = {
  GREEN: { min: 10, max: 60 },
  YELLOW: { min: 110, max: 150 },
  RED: { min: 210, max: 400 },
  NEVER: null,
} as const;
type Freshness = keyof typeof FRESHNESS_RANGES;

/** Catálogos que necesita el generador, en orden estable. */
export interface DemoCatalogs {
  /** Códigos de grado ordenados del primero al último. */
  gradeCodes: string[];
  neighborhoods: { id: number; localityId: number }[];
}

export interface DemoStudent {
  profileId: string;
  studentId: string;
  userId: string;
  email: string;
  documentTypeCode: string;
  documentNumber: string;
  firstNames: string;
  lastNames: string;
  birthDate: Date;
  genderCode: string;
  phone: string;
  address: string;
  localityId: number;
  neighborhoodId: number;
  gradeCode: string;
  groupName: string;
  status: StudentStatus;
  readyToGraduate: boolean;
  graduatedAt: Date | null;
  occupationStatus: OccupationStatus | null;
  occupationPlace: string | null;
  occupationSince: Date | null;
  studyPlace: string | null;
  studySince: Date | null;
  workPlace: string | null;
  workSince: Date | null;
  dataUpdatedAt: Date | null;
}

export interface DemoConsent {
  id: string;
  studentId: string;
  userId: string;
  givenBy: 'STUDENT' | 'GUARDIAN';
  guardianFullName: string | null;
  guardianDocumentType: string | null;
  guardianDocumentNumber: string | null;
  guardianRelationship: string | null;
  acceptedAt: Date;
}

export interface DemoCampaign {
  id: string;
  title: string;
  description: string;
  emailMessage: string;
  status: 'ACTIVE' | 'CLOSED';
  startsAt: Date;
  endsAt: Date;
  criteriaStatuses: StudentStatus[];
  fieldsToUpdate: CampaignFieldToUpdate[];
}

export interface DemoEnrollment {
  id: string;
  studentId: string;
  campaignOrigin: CampaignOrigin;
  campaignId: string;
  status: EnrollmentStatus;
  enrolledAt: Date;
  updatedAt: Date;
}

/** Inscripción en Graduados. El id de esa campaña lo pone la migración del colegio. */
export type DemoGraduatesEnrollment = Omit<DemoEnrollment, 'campaignId' | 'campaignOrigin'>;

export interface DemoSchool {
  id: string;
  name: string;
  slug: string;
  daneCode: string;
  schemaName: string;
  neighborhoodId: number;
  admin: { userId: string; email: string };
  students: DemoStudent[];
  consents: DemoConsent[];
  campaigns: DemoCampaign[];
  enrollments: DemoEnrollment[];
  graduatesStartsAt: Date;
  graduatesEnrollments: DemoGraduatesEnrollment[];
}

export interface DemoData {
  schools: DemoSchool[];
  districtCampaign: DemoCampaign;
}

const bogotaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Instante que está `days` días antes de `today` (negativo = en el futuro). */
function daysAgo(today: Date, days: number): Date {
  return new Date(today.getTime() - days * MS_PER_DAY);
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

/** Barrio de residencia: la mayoría vive en la localidad del colegio. */
function pickNeighborhood(catalogs: DemoCatalogs, schoolLocalityId: number) {
  const nearby = catalogs.neighborhoods.filter((item) => item.localityId === schoolLocalityId);
  const isNearby = faker.datatype.boolean(0.7);
  return faker.helpers.arrayElement(isNearby ? nearby : catalogs.neighborhoods);
}

/** Las columnas viejas ya no se llenan; se borran en otro PR. */
const NO_LEGACY_OCCUPATION = { occupationPlace: null, occupationSince: null };

/** Quien no ha respondido la ocupación. */
const NO_OCCUPATION = {
  occupationStatus: null,
  ...NO_LEGACY_OCCUPATION,
  studyPlace: null,
  studySince: null,
  workPlace: null,
  workSince: null,
};

/** Ocupación de un egresado. Si no estudia ni trabaja no hay lugar ni fecha. */
function buildOccupation(graduationYear: number) {
  const occupationStatus = faker.helpers.arrayElement<OccupationStatus>([
    'STUDYING',
    'WORKING',
    'BOTH',
    'NEITHER',
  ]);
  const university = `Universidad Ficticia ${faker.location.city()}`;
  const company = faker.company.name();
  const studies = occupationStatus === 'STUDYING' || occupationStatus === 'BOTH';
  const works = occupationStatus === 'WORKING' || occupationStatus === 'BOTH';
  return {
    occupationStatus,
    ...NO_LEGACY_OCCUPATION,
    studyPlace: studies ? university : null,
    // Quince días después del grado: así nunca queda en el futuro.
    studySince: studies ? new Date(Date.UTC(graduationYear, 11, 15)) : null,
    workPlace: works ? company : null,
    workSince: works ? new Date(Date.UTC(graduationYear, 11, 20)) : null,
  };
}

/**
 * Crea el estudiante número `index` de un colegio. Uno de cada cinco es egresado;
 * los activos se reparten por turnos entre los grados.
 *
 * Unos pocos quedan fijos por número para que los tableros tengan todos los casos:
 * egresados recién graduados (sin responder ocupación) y estudiantes inactivos.
 */
function buildStudent(
  catalogs: DemoCatalogs,
  today: Date,
  school: { letter: string; number: number; localityId: number },
  index: number,
) {
  const todayDate = bogotaDate.format(today);
  const year = Number(todayDate.slice(0, 4));
  const isAlumni = index % 5 === 0;
  const isRecentGraduate = index % 20 === 5;
  const isInactive = index % 40 === 7;
  const activeIndex = index - Math.floor(index / 5) - 1;
  const gradeIndex = isAlumni
    ? catalogs.gradeCodes.length - 1
    : activeIndex % catalogs.gradeCodes.length;
  const gradeCode = catalogs.gradeCodes[gradeIndex];
  const isLastGrade = gradeIndex === catalogs.gradeCodes.length - 1;

  // Se sortea siempre, aunque se descarte, para no correr la secuencia de faker.
  const pastYears = faker.number.int({ min: 1, max: 6 });
  const yearsSinceGraduation = isRecentGraduate ? 0 : pastYears;
  const extraYear = faker.number.int({ min: 0, max: 1 });
  const age = isAlumni ? 17 + yearsSinceGraduation : gradeIndex + 6 + extraYear;
  const month = faker.number.int({ min: 1, max: 12 });
  const day = faker.number.int({ min: 1, max: 28 });
  const birthDate = `${year - age}-${pad(month)}-${pad(day)}`;
  const isMinor = isMinorOn(birthDate, todayDate);
  const realAge = isMinor ? Math.min(age, 17) : age;

  const sex = faker.helpers.arrayElement(['female', 'male'] as const);
  const neighborhood = pickNeighborhood(catalogs, school.localityId);
  const occupation = buildOccupation(year - yearsSinceGraduation);
  const isReady = faker.datatype.boolean(0.7);
  const freshness = faker.helpers.weightedArrayElement<Freshness>([
    { value: 'GREEN', weight: 40 },
    { value: 'YELLOW', weight: 25 },
    { value: 'RED', weight: 25 },
    { value: 'NEVER', weight: 10 },
  ]);
  // Se sortea aunque nunca se haya actualizado, para gastar siempre lo mismo de faker.
  const updatedDaysAgo = faker.number.int(FRESHNESS_RANGES[freshness] ?? FRESHNESS_RANGES.GREEN);
  const sequence = pad(index, 3);

  const student: DemoStudent = {
    profileId: faker.string.uuid(),
    studentId: faker.string.uuid(),
    userId: faker.string.uuid(),
    email: `estudiante.${school.letter}${sequence}${DEMO_EMAIL_DOMAIN}`,
    documentTypeCode: realAge >= 18 ? 'CC' : realAge >= 7 ? 'TI' : 'RC',
    // 999 no lo usa ningún documento real; así se reconoce que es de mentira.
    documentNumber: `999${school.number}${pad(index, 6)}`,
    firstNames: faker.person.firstName(sex),
    lastNames: `${faker.person.lastName()} ${faker.person.lastName()}`,
    birthDate: new Date(birthDate),
    genderCode: sex === 'female' ? 'F' : 'M',
    phone: `300000${faker.string.numeric(4)}`,
    address: `Calle ${faker.number.int({ min: 1, max: 110 })} # ${faker.number.int({ min: 1, max: 60 })}-${faker.number.int({ min: 1, max: 99 })}`,
    localityId: neighborhood.localityId,
    neighborhoodId: neighborhood.id,
    gradeCode,
    groupName: faker.helpers.arrayElement(['A', 'B']),
    status: isAlumni ? 'ALUMNI' : isInactive ? 'INACTIVE' : 'ACTIVE',
    // Graduar no apaga la marca: así la promoción del año sigue contando.
    readyToGraduate: isRecentGraduate || (!isAlumni && !isInactive && isLastGrade && isReady),
    graduatedAt: null,
    ...(isAlumni && !isRecentGraduate ? occupation : NO_OCCUPATION),
    dataUpdatedAt: freshness === 'NEVER' ? null : daysAgo(today, updatedDaysAgo),
  };
  if (isAlumni) {
    // Los recién graduados quedan con fecha de hoy, para que caigan en el año actual
    // sea cual sea el día en que se corra el seed. Los demás, el 30 de noviembre.
    student.graduatedAt = isRecentGraduate
      ? today
      : new Date(Date.UTC(year - yearsSinceGraduation, 10, 30, 17));
  }
  return { student, freshness, isMinor };
}

/** Consentimiento de un estudiante: por los menores responde su acudiente (Ley 1581). */
function buildConsent(today: Date, student: DemoStudent, isMinor: boolean) {
  // Se sortea todo siempre, sea menor o no, para no correr la secuencia de faker.
  const id = faker.string.uuid();
  const accepted = faker.datatype.boolean(0.85);
  const guardianName = `${faker.person.firstName()} ${faker.person.lastName()}`;
  const relationship = faker.helpers.arrayElement(['Madre', 'Padre', 'Acudiente']);
  const acceptedDaysAgo = faker.number.int({ min: 1, max: 300 });
  if (!accepted) return null;
  const consent: DemoConsent = {
    id,
    studentId: student.studentId,
    userId: student.userId,
    givenBy: isMinor ? 'GUARDIAN' : 'STUDENT',
    guardianFullName: isMinor ? guardianName : null,
    guardianDocumentType: isMinor ? 'CC' : null,
    guardianDocumentNumber: isMinor ? `9998${student.documentNumber.slice(3)}` : null,
    guardianRelationship: isMinor ? relationship : null,
    acceptedAt: daysAgo(today, acceptedDaysAgo),
  };
  return consent;
}

/**
 * Inscripciones en la campaña Graduados de un colegio. Solo entra la promoción del año:
 * los "por graduarse" activos y los que se graduaron hoy (antes de graduarse lo eran).
 * Quien tiene los datos en verde ya cumplió; del resto, uno sí y otro no quedó inscrito.
 */
function buildGraduatesEnrollments(today: Date, students: DemoStudent[]) {
  const enrollments: DemoGraduatesEnrollment[] = [];
  let pending = 0;
  for (const student of students) {
    if (!student.readyToGraduate) continue;
    const { studentId, dataUpdatedAt } = student;
    const age = dataUpdatedAt ? (today.getTime() - dataUpdatedAt.getTime()) / MS_PER_DAY : null;
    const updatedAt = age !== null && age <= FRESHNESS_RANGES.GREEN.max ? dataUpdatedAt : null;
    if (!updatedAt) {
      pending += 1;
      if (pending % 2 === 0) continue;
    }
    const enrolledAt = updatedAt ?? daysAgo(today, faker.number.int({ min: 1, max: 60 }));
    enrollments.push({
      id: faker.string.uuid(),
      studentId,
      status: updatedAt ? 'UPDATED' : 'ENROLLED',
      enrolledAt,
      updatedAt: enrolledAt,
    });
  }
  return enrollments;
}

/** Las dos campañas institucionales de un colegio: una abierta y una cerrada. */
function buildCampaigns(today: Date): { open: DemoCampaign; closed: DemoCampaign } {
  return {
    open: {
      id: faker.string.uuid(),
      title: 'Actualiza tus datos de contacto',
      description: 'Confirma tu correo, teléfono y dirección.',
      emailMessage: 'Ayúdanos a mantener tus datos al día.',
      status: 'ACTIVE',
      startsAt: daysAgo(today, 75),
      endsAt: daysAgo(today, -30),
      criteriaStatuses: ['ACTIVE'],
      fieldsToUpdate: ['email', 'phone', 'address'],
    },
    closed: {
      id: faker.string.uuid(),
      title: 'Seguimiento a egresados',
      description: 'Cuéntanos qué estás haciendo después de graduarte.',
      emailMessage: 'Queremos saber cómo te ha ido.',
      status: 'CLOSED',
      startsAt: daysAgo(today, 160),
      endsAt: daysAgo(today, 100),
      criteriaStatuses: ['ALUMNI'],
      fieldsToUpdate: [
        'occupationStatus',
        'occupationPlace',
        'occupationSince',
        'studyPlace',
        'studySince',
        'workPlace',
        'workSince',
      ],
    },
  };
}

/**
 * Inscribe (o no) a un estudiante. Queda UPDATED solo si su última actualización
 * cae dentro de la campaña (`updatedIn`); así el semáforo y la inscripción cuadran.
 */
function buildEnrollment(
  today: Date,
  student: DemoStudent,
  freshness: Freshness,
  campaign: { id: string; origin: CampaignOrigin; updatedIn: Freshness; min: number; max: number },
  probability: number,
): DemoEnrollment | null {
  const id = faker.string.uuid();
  const joins = faker.datatype.boolean(probability);
  const enrolledDaysAgo = faker.number.int({ min: campaign.min, max: campaign.max });
  if (!joins) return null;
  const updatedAt = freshness === campaign.updatedIn ? student.dataUpdatedAt : null;
  const enrolledAt = updatedAt ?? daysAgo(today, enrolledDaysAgo);
  return {
    id,
    studentId: student.studentId,
    campaignOrigin: campaign.origin,
    campaignId: campaign.id,
    status: updatedAt ? 'UPDATED' : 'ENROLLED',
    enrolledAt,
    updatedAt: enrolledAt,
  };
}

function buildSchool(
  catalogs: DemoCatalogs,
  today: Date,
  number: number,
  neighborhood: { id: number; localityId: number },
): DemoSchool {
  const letter = number === 1 ? 'a' : 'b';
  const school: DemoSchool = {
    id: faker.string.uuid(),
    name: `Colegio Demo ${letter.toUpperCase()} (datos ficticios)`,
    slug: `${DEMO_SLUG_PREFIX}colegio-${letter}`,
    daneCode: `99900000000${number}`,
    schemaName: `tenant_${faker.string.hexadecimal({ length: 12, casing: 'lower', prefix: '' })}`,
    neighborhoodId: neighborhood.id,
    admin: { userId: faker.string.uuid(), email: `admin.${letter}${DEMO_EMAIL_DOMAIN}` },
    students: [],
    consents: [],
    campaigns: [],
    enrollments: [],
    graduatesStartsAt: daysAgo(today, 70),
    graduatesEnrollments: [],
  };
  const { open, closed } = buildCampaigns(today);
  school.campaigns = [open, closed];

  for (let index = 1; index <= STUDENTS_PER_SCHOOL; index += 1) {
    const { student, freshness, isMinor } = buildStudent(
      catalogs,
      today,
      { letter, number, localityId: neighborhood.localityId },
      index,
    );
    school.students.push(student);
    const consent = buildConsent(today, student, isMinor);
    if (consent) school.consents.push(consent);

    const isAlumni = student.status === 'ALUMNI';
    const enrollments = [
      buildEnrollment(
        today,
        student,
        freshness,
        isAlumni
          ? { id: closed.id, origin: 'INSTITUTIONAL', updatedIn: 'YELLOW', min: 105, max: 155 }
          : { id: open.id, origin: 'INSTITUTIONAL', updatedIn: 'GREEN', min: 1, max: 60 },
        0.5,
      ),
      buildEnrollment(
        today,
        student,
        freshness,
        {
          id: DEMO_DISTRICT_CAMPAIGN_ID,
          origin: 'DISTRICT',
          updatedIn: 'GREEN',
          min: 1,
          max: 60,
        },
        0.3,
      ),
    ];
    // Se arman siempre (para gastar lo mismo de faker) y luego se descarta lo que no
    // podría pasar: un inactivo no se inscribe, y quien se graduó hoy no era egresado
    // cuando corrió la campaña de egresados.
    if (student.status === 'INACTIVE') continue;
    school.enrollments.push(
      ...enrollments
        .filter((item) => item !== null)
        .filter((item) => !(item.campaignId === closed.id && student.graduatedAt === today)),
    );
  }
  return school;
}

/**
 * Arma todo el conjunto demo.
 * @param catalogs grados y barrios cargados por `db:seed`, en orden estable.
 * @param today instante que se toma como "hoy" para las fechas.
 * @returns dos colegios en localidades distintas y la campaña distrital.
 * @throws Error si faltan catálogos.
 */
export function generateDemoData(catalogs: DemoCatalogs, today: Date): DemoData {
  const first = catalogs.neighborhoods[0];
  const second = catalogs.neighborhoods.find((item) => item.localityId !== first?.localityId);
  if (!first || !second || catalogs.gradeCodes.length === 0) {
    throw new Error('Faltan catálogos: corre primero pnpm --filter api db:seed');
  }
  faker.seed(2027);
  const schools = [buildSchool(catalogs, today, 1, first), buildSchool(catalogs, today, 2, second)];
  // Van al final para que las personas y sus ids no cambien por estas inscripciones.
  for (const school of schools) {
    school.graduatesEnrollments = buildGraduatesEnrollments(today, school.students);
  }
  return {
    schools,
    districtCampaign: {
      id: DEMO_DISTRICT_CAMPAIGN_ID,
      title: 'Censo distrital de datos (demo)',
      description: 'La Secretaría de Educación te invita a revisar tus datos.',
      emailMessage: 'Actualiza tus datos para la Secretaría de Educación.',
      status: 'ACTIVE',
      startsAt: daysAgo(today, 70),
      endsAt: daysAgo(today, -45),
      criteriaStatuses: [],
      fieldsToUpdate: CAMPAIGN_FIELDS_TO_UPDATE.slice(0, 5),
    },
  };
}
