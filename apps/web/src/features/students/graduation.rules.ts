import {
  StudentStatus,
  type GraduateSkipReason,
  type GraduateStudentsResponse,
  type StudentListItem,
} from '@nexoedu/shared';
import { GRADUATION_GRADE } from './students.rules';

/** Texto de cada motivo de `skipped`; la API solo manda el código. */
const SKIP_REASON_TEXT: Record<GraduateSkipReason, string> = {
  NOT_FOUND: 'no está en tu institución.',
  ALREADY_ALUMNI: 'ya es egresado.',
  INACTIVE: 'está inactivo.',
  NOT_GRADE_11: 'no es de grado 11.',
  NOT_READY_TO_GRADUATE: 'no está marcado para graduarse.',
};

/** Lo que se muestra después de graduar: quiénes pasaron y quiénes no, con el motivo. */
export interface GraduationResult {
  graduated: StudentListItem[];
  skipped: { student: StudentListItem; reason: string }[];
}

/**
 * Si se puede intentar graduar: activo y de grado 11.
 *
 * La lista no trae `readyToGraduate`, así que aquí no se sabe si tiene la marca;
 * a quien le falte, la API lo devuelve en `skipped` con el motivo.
 */
export function canSelectToGraduate(student: StudentListItem): boolean {
  return student.status === StudentStatus.ACTIVE && student.gradeCode === GRADUATION_GRADE;
}

/** Cruza la respuesta con los estudiantes que se enviaron, para mostrar nombres y no ids. */
export function toGraduationResult(
  students: StudentListItem[],
  { skipped }: GraduateStudentsResponse,
): GraduationResult {
  const reasons = new Map(skipped.map(({ studentId, reason }) => [studentId, reason]));
  return {
    graduated: students.filter((student) => !reasons.has(student.id)),
    skipped: students.flatMap((student) => {
      const reason = reasons.get(student.id);
      return reason === undefined ? [] : [{ student, reason: SKIP_REASON_TEXT[reason] }];
    }),
  };
}

/** "1 estudiante" o "3 estudiantes". */
export function studentCount(count: number): string {
  return count === 1 ? '1 estudiante' : `${count} estudiantes`;
}

/** "Ana Ruiz y Luis Vega ya aparecen en Egresados." Con más de tres no los nombra a todos. */
export function graduatedMessage(students: StudentListItem[]): string {
  const names = students.map(({ firstNames, lastNames }) => `${firstNames} ${lastNames}`);
  const shown = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} más`] : names;
  const verb = names.length === 1 ? 'aparece' : 'aparecen';
  return `${new Intl.ListFormat('es').format(shown)} ya ${verb} en Egresados.`;
}
