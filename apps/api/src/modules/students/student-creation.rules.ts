import type { CreateStudentRequest } from '@nexoedu/shared';

const bogotaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Revisa edad y grado después de validar el formato de la fecha en el DTO.
 * @param input Datos de nacimiento, grado y marca de graduación.
 * @param now Instante de la petición para calcular la fecha en Bogotá.
 * @returns Errores de validación por campo.
 */
export function findStudentCreationErrors(
  input: Pick<CreateStudentRequest, 'birthDate' | 'gradeCode' | 'readyToGraduate'>,
  now: Date,
): { field: string; message: string }[] {
  const today = bogotaDate.format(now);
  const { birthDate, gradeCode, readyToGraduate } = input;
  const yearDifference = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  const age = today.slice(5) < birthDate.slice(5) ? yearDifference - 1 : yearDifference;
  const errors = [];
  if (age < 4 || age > 25) {
    errors.push({ field: 'birthDate', message: 'El estudiante debe tener entre 4 y 25 años.' });
  }
  if (readyToGraduate && gradeCode !== '11') {
    errors.push({ field: 'readyToGraduate', message: 'Solo se puede marcar en grado 11.' });
  }
  return errors;
}
