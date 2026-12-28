import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isMinorOn } from '../../../src/core/auth/activation.rules';
import { generateDemoData, type DemoCatalogs } from './demo-data.rules';

/** Los mismos catálogos que carga `db:seed`. */
function readData<T>(fileName: string): T[] {
  return JSON.parse(readFileSync(join(__dirname, '../data', fileName), 'utf8')) as T[];
}

const catalogs: DemoCatalogs = {
  gradeCodes: readData<{ code: string }>('grades.json').map((grade) => grade.code),
  neighborhoods: readData<{ id: number; locality_id: number }>('neighborhoods.json').map(
    (item) => ({ id: item.id, localityId: item.locality_id }),
  ),
};

const today = new Date('2026-12-29T12:00:00-05:00');
const data = generateDemoData(catalogs, today);
const students = data.schools.flatMap((school) => school.students);

describe('generateDemoData', () => {
  it('da lo mismo en dos corridas con la misma fecha', () => {
    expect(generateDemoData(catalogs, today)).toEqual(data);
  });

  it('mantiene personas e ids aunque cambie el día', () => {
    const later = generateDemoData(catalogs, new Date('2027-01-09T12:00:00-05:00'));
    const identity = (set: typeof data) =>
      set.schools.map((school) => ({
        schema: school.schemaName,
        students: school.students.map((s) => [s.studentId, s.userId, s.documentNumber]),
        enrollments: school.enrollments.map((e) => e.id),
      }));
    expect(identity(later)).toEqual(identity(data));
  });

  it('usa documentos 999 y correos demo, sin repetir', () => {
    const documents = students.map((student) => student.documentNumber);
    expect(documents.every((value) => /^999\d+$/.test(value))).toBe(true);
    expect(new Set(documents).size).toBe(students.length);
    const emails = [
      ...students.map((student) => student.email),
      ...data.schools.map((school) => school.admin.email),
    ];
    expect(emails.every((email) => /^[a-z0-9.]+@demo\.nexoedu\.test$/.test(email))).toBe(true);
    expect(new Set(emails).size).toBe(emails.length);
  });

  it('pone unos 200 estudiantes por colegio y cerca de 20% egresados', () => {
    for (const school of data.schools) {
      expect(school.students.length).toBeGreaterThanOrEqual(180);
      expect(school.students.length).toBeLessThanOrEqual(220);
      const alumni = school.students.filter((s) => s.status === 'ALUMNI');
      expect(alumni.length / school.students.length).toBeGreaterThanOrEqual(0.15);
      expect(alumni.length / school.students.length).toBeLessThanOrEqual(0.25);
      expect(school.students.some((s) => s.readyToGraduate)).toBe(true);
      for (const student of alumni) {
        const status = student.occupationStatus;
        const studies = status === 'STUDYING' || status === 'BOTH';
        const works = status === 'WORKING' || status === 'BOTH';
        expect(student.studyPlace !== null).toBe(studies);
        expect(student.studySince !== null).toBe(studies);
        expect(student.workPlace !== null).toBe(works);
        expect(student.workSince !== null).toBe(works);
        expect(student.occupationPlace).toBeNull();
      }
    }
  });

  it('tiene egresados sin responder y graduados en el año en que corre', () => {
    for (const school of data.schools) {
      const alumni = school.students.filter((s) => s.status === 'ALUMNI');
      expect(alumni.some((s) => s.occupationStatus === null)).toBe(true);
      const recent = alumni.filter((s) => s.graduatedAt?.getUTCFullYear() === 2026);
      expect(recent.length).toBeGreaterThan(0);
      expect(recent.every((s) => s.readyToGraduate && s.gradeCode === '11')).toBe(true);
    }
  });

  it('tiene algunos inactivos, sin inscripciones', () => {
    for (const school of data.schools) {
      const inactive = school.students.filter((s) => s.status === 'INACTIVE');
      expect(inactive.length).toBeGreaterThan(0);
      const ids = new Set(inactive.map((s) => s.studentId));
      const all = [...school.enrollments, ...school.graduatesEnrollments];
      expect(all.some((e) => ids.has(e.studentId))).toBe(false);
    }
  });

  it('en Graduados hay quien cumplió, quien solo se inscribió y quien falta', () => {
    for (const school of data.schools) {
      const cohort = school.students.filter((s) => s.readyToGraduate);
      const ids = new Set(cohort.map((s) => s.studentId));
      const enrollments = school.graduatesEnrollments;
      expect(enrollments.every((e) => ids.has(e.studentId))).toBe(true);
      expect(enrollments.some((e) => e.status === 'UPDATED')).toBe(true);
      expect(enrollments.some((e) => e.status === 'ENROLLED')).toBe(true);
      expect(enrollments.length).toBeLessThan(cohort.length);
      expect(enrollments.every((e) => e.enrolledAt >= school.graduatesStartsAt)).toBe(true);
    }
  });

  it('deja las fechas de actualización a más de 15 días de los cortes del semáforo', () => {
    for (const { dataUpdatedAt } of students) {
      if (dataUpdatedAt === null) continue;
      const days = (today.getTime() - dataUpdatedAt.getTime()) / 86_400_000;
      expect(Math.abs(days - 90)).toBeGreaterThan(15);
      expect(Math.abs(days - 180)).toBeGreaterThan(15);
    }
  });

  it('pide el consentimiento de los menores al acudiente', () => {
    for (const school of data.schools) {
      for (const consent of school.consents) {
        const student = school.students.find((s) => s.studentId === consent.studentId);
        const birthDate = student?.birthDate.toISOString().slice(0, 10) ?? '';
        const minor = isMinorOn(birthDate, '2026-12-29');
        expect(consent.givenBy).toBe(minor ? 'GUARDIAN' : 'STUDENT');
        expect(consent.guardianFullName !== null).toBe(minor);
      }
      expect(school.consents.length).toBeLessThan(school.students.length);
    }
  });

  it('pone cada barrio en su localidad y los colegios en localidades distintas', () => {
    const localityOf = new Map(catalogs.neighborhoods.map((n) => [n.id, n.localityId]));
    for (const student of students) {
      expect(student.localityId).toBe(localityOf.get(student.neighborhoodId));
    }
    const [first, second] = data.schools.map((school) => localityOf.get(school.neighborhoodId));
    expect(first).not.toBe(second);
  });

  it('crea campañas abiertas y cerradas, la distrital y ninguna inscripción repetida', () => {
    expect(data.districtCampaign.status).toBe('ACTIVE');
    for (const school of data.schools) {
      expect(school.campaigns.map((c) => c.status).sort()).toEqual(['ACTIVE', 'CLOSED']);
      const keys = school.enrollments.map(
        (e) => `${e.studentId}:${e.campaignOrigin}:${e.campaignId}`,
      );
      expect(new Set(keys).size).toBe(keys.length);
      expect(school.enrollments.some((e) => e.campaignOrigin === 'DISTRICT')).toBe(true);
    }
  });
});
