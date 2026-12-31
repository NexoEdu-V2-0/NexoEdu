import { StudentStatus, type UpdateStudentAcademicRequest } from '@nexoedu/shared';

/** Datos académicos que el admin puede cambiar (HU-29). */
export interface AcademicData {
  gradeCode: string;
  status: StudentStatus;
  groupName: string | null;
  readyToGraduate: boolean;
}

/** Campos que se comparan y se guardan en el historial, en este orden. */
export const ACADEMIC_FIELDS = ['gradeCode', 'status', 'groupName', 'readyToGraduate'] as const;

/**
 * Indica si la petición no trae ningún campo para cambiar.
 * @param input Cuerpo ya validado por el DTO.
 */
export function isEmptyAcademicUpdate(input: UpdateStudentAcademicRequest): boolean {
  return ACADEMIC_FIELDS.every((field) => input[field] === undefined);
}

/**
 * Toma solo los datos académicos de un estudiante.
 * @param student Estudiante como sale de la base.
 */
export function pickAcademicData(student: AcademicData): AcademicData {
  const { gradeCode, status, groupName, readyToGraduate } = student;
  return { gradeCode, status, groupName, readyToGraduate };
}

/**
 * Aplica los cambios sobre los datos actuales. Lo que no viene se queda igual.
 * @param current Datos académicos actuales.
 * @param input Cambios pedidos.
 * @returns Cómo quedaría el estudiante. Un grupo vacío queda como null.
 */
export function applyAcademicUpdate(
  current: AcademicData,
  input: UpdateStudentAcademicRequest,
): AcademicData {
  return {
    gradeCode: input.gradeCode ?? current.gradeCode,
    status: input.status ?? current.status,
    groupName: input.groupName === undefined ? current.groupName : input.groupName || null,
    readyToGraduate: input.readyToGraduate ?? current.readyToGraduate,
  };
}

/**
 * Revisa que el cambio respete las reglas académicas.
 * @param current Datos académicos actuales.
 * @param input Cambios pedidos.
 * @returns Errores por campo; [] si se puede aplicar.
 */
export function findAcademicUpdateErrors(
  current: AcademicData & { withdrawnAt: Date | null },
  input: UpdateStudentAcademicRequest,
): { field: string; message: string }[] {
  const errors: { field: string; message: string }[] = [];

  // Graduar es de HU-34, que exige grado 11 con la marca y pone graduatedAt.
  // Si se pudiera hacer aquí tendríamos egresados sin fecha de graduación.
  if (input.status !== undefined && input.status !== current.status) {
    if (input.status === StudentStatus.ALUMNI) {
      errors.push({ field: 'status', message: 'Para graduar usa la graduación de grado 11.' });
    } else if (current.status === StudentStatus.ALUMNI) {
      errors.push({ field: 'status', message: 'Un egresado no cambia de estado desde aquí.' });
    } else if (current.withdrawnAt !== null) {
      // Activarlo aquí lo dejaría sin membresía: activo en el colegio pero sin poder entrar.
      errors.push({
        field: 'status',
        message: 'Está retirado de la institución. Para que vuelva, matricúlalo con su documento.',
      });
    }
  }

  // Revisamos cómo quedaría y no solo lo que llega: si cambian el grado de 11 a
  // otro y la marca sigue puesta, el admin tiene que quitarla en la misma petición.
  const after = applyAcademicUpdate(current, input);
  if (after.readyToGraduate && after.gradeCode !== '11') {
    errors.push({
      field: 'readyToGraduate',
      message: 'Solo se puede marcar en grado 11. Si cambias el grado, quita la marca.',
    });
  }
  return errors;
}
