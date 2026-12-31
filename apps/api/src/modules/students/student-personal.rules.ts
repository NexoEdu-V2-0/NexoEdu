import type { UpdateStudentPersonalRequest } from '@nexoedu/shared';
import { findStudentCreationErrors } from './student-creation.rules';

/** Datos personales, de contacto y residencia que la institución puede corregir (HU-103). */
export interface PersonalData {
  documentTypeCode: string;
  documentNumber: string;
  firstNames: string;
  lastNames: string;
  birthDate: Date;
  genderCode: string;
  email: string;
  phone: string | null;
  address: string | null;
  localityId: number;
  neighborhoodId: number;
}

/** Campos que se comparan y se guardan en el historial, en este orden. */
export const PERSONAL_FIELDS = [
  'documentTypeCode',
  'documentNumber',
  'firstNames',
  'lastNames',
  'birthDate',
  'genderCode',
  'email',
  'phone',
  'address',
  'localityId',
  'neighborhoodId',
] as const satisfies readonly (keyof PersonalData)[];

/** Mensaje cuando intentan cambiar el correo de una cuenta que ya está en uso. */
export const EMAIL_LOCKED_MESSAGE =
  'El estudiante ya activó su cuenta con este correo, por eso no se puede cambiar desde aquí.';

/**
 * Indica si la petición no trae ningún campo para cambiar.
 * @param input Cuerpo ya validado por el DTO.
 */
export function isEmptyPersonalUpdate(input: UpdateStudentPersonalRequest): boolean {
  return PERSONAL_FIELDS.every((field) => input[field] === undefined);
}

/**
 * Toma solo los datos personales de un estudiante.
 * @param student Estudiante como sale de la base.
 */
export function pickPersonalData(student: PersonalData): PersonalData {
  return {
    documentTypeCode: student.documentTypeCode,
    documentNumber: student.documentNumber,
    firstNames: student.firstNames,
    lastNames: student.lastNames,
    birthDate: student.birthDate,
    genderCode: student.genderCode,
    email: student.email,
    phone: student.phone,
    address: student.address,
    localityId: student.localityId,
    neighborhoodId: student.neighborhoodId,
  };
}

/**
 * Aplica las correcciones sobre los datos actuales. Lo que no viene se queda igual.
 * @param current Datos personales actuales.
 * @param input Correcciones pedidas.
 * @returns Cómo quedaría el estudiante. Un teléfono o una dirección vacíos quedan como null.
 */
export function applyPersonalUpdate(
  current: PersonalData,
  input: UpdateStudentPersonalRequest,
): PersonalData {
  return {
    documentTypeCode: input.documentTypeCode ?? current.documentTypeCode,
    documentNumber: input.documentNumber ?? current.documentNumber,
    firstNames: input.firstNames ?? current.firstNames,
    lastNames: input.lastNames ?? current.lastNames,
    birthDate: input.birthDate === undefined ? current.birthDate : new Date(input.birthDate),
    genderCode: input.genderCode ?? current.genderCode,
    email: input.email ?? current.email,
    phone: input.phone === undefined ? current.phone : input.phone || null,
    address: input.address === undefined ? current.address : input.address || null,
    localityId: input.localityId ?? current.localityId,
    neighborhoodId: input.neighborhoodId ?? current.neighborhoodId,
  };
}

/**
 * Revisa las reglas que dependen de cómo está hoy el estudiante.
 * @param changed Nombres de los campos que de verdad cambian.
 * @param after Cómo quedarían los datos.
 * @param pendingActivation Si la cuenta todavía no se ha activado.
 * @param now Instante de la petición, para calcular la edad.
 * @returns Errores por campo; [] si se puede guardar.
 */
export function findPersonalUpdateErrors(
  changed: readonly string[],
  after: PersonalData,
  pendingActivation: boolean,
  now: Date,
): { field: string; message: string }[] {
  const errors: { field: string; message: string }[] = [];
  // Solo si cambian la fecha: un egresado mayor de 25 debe poder corregir su nombre.
  if (changed.includes('birthDate')) {
    const birthDate = after.birthDate.toISOString().slice(0, 10);
    errors.push(...findStudentCreationErrors({ birthDate, gradeCode: '' }, now));
  }
  // Con ese correo entra a su cuenta: si el colegio pudiera cambiarlo, podría
  // pedir una contraseña nueva y entrar como el estudiante.
  if (changed.includes('email') && !pendingActivation) {
    errors.push({ field: 'email', message: EMAIL_LOCKED_MESSAGE });
  }
  return errors;
}
