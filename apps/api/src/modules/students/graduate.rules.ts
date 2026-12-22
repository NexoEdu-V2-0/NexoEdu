import { GraduateSkipReason, StudentStatus, type GraduateSkippedStudent } from '@nexoedu/shared';

/** Único grado desde el que se puede graduar. */
export const GRADUATION_GRADE = '11';

/** Lo mínimo que se necesita de un estudiante para saber si se puede graduar. */
export interface GraduationCandidate {
  status: StudentStatus;
  gradeCode: string;
  readyToGraduate: boolean;
}

/**
 * Dice por qué un estudiante no se puede graduar.
 * @param student Estudiante encontrado en el colegio, o null si no está ahí.
 * @returns El primer motivo que cumpla, o null si se puede graduar.
 */
export function findSkipReason(student: GraduationCandidate | null): GraduateSkipReason | null {
  // El orden lo fija el contrato (§6.2): con varios motivos solo se informa el primero.
  if (!student) return GraduateSkipReason.NOT_FOUND;
  if (student.status === StudentStatus.ALUMNI) return GraduateSkipReason.ALREADY_ALUMNI;
  if (student.status === StudentStatus.INACTIVE) return GraduateSkipReason.INACTIVE;
  if (student.gradeCode !== GRADUATION_GRADE) return GraduateSkipReason.NOT_GRADE_11;
  if (!student.readyToGraduate) return GraduateSkipReason.NOT_READY_TO_GRADUATE;
  return null;
}

/**
 * Separa los ids pedidos entre los que se gradúan y los que se saltan.
 * @param studentIds Ids que llegaron en la petición.
 * @param students Filas encontradas en el colegio (las que no existen no vienen).
 * @returns Ambas listas, en el orden en que se pidieron los ids.
 */
export function splitGraduation(
  studentIds: readonly string[],
  students: readonly (GraduationCandidate & { id: string })[],
): { toGraduate: string[]; skipped: GraduateSkippedStudent[] } {
  const byId = new Map(students.map((student) => [student.id, student]));
  const toGraduate: string[] = [];
  const skipped: GraduateSkippedStudent[] = [];
  for (const studentId of studentIds) {
    // Postgres devuelve los uuid en minúscula aunque se pidan en mayúscula.
    const student = byId.get(studentId.toLowerCase()) ?? null;
    const reason = findSkipReason(student);
    if (reason) skipped.push({ studentId, reason });
    else toGraduate.push(studentId.toLowerCase());
  }
  return { toGraduate, skipped };
}
