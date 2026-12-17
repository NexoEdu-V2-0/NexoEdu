import type { CreateStudentRequest } from '@nexoedu/shared';
import { z } from 'zod';
import { ageInYears, GRADUATION_GRADE } from './students.rules';

const BIRTH_DATE_MESSAGE = 'Debe tener entre 4 y 25 años.';

const required = (message: string) => z.string().trim().min(1, message);

// Un opcional vacío viaja como null: la API no guarda textos en blanco.
const optionalText = z
  .string()
  .trim()
  .nullish()
  .transform((value) => value || null);

const selectedId = (message: string) => z.number({ message }).int().positive({ message });

/**
 * Validación del alta de un estudiante, tipada con el contrato compartido.
 * Repite las reglas de la API para avisar antes de enviar; la API vuelve a validar.
 */
export const createStudentSchema: z.ZodType<CreateStudentRequest, CreateStudentRequest> = z
  .object({
    documentTypeCode: required('Elige el tipo de documento.'),
    // Igual que la API: se quitan puntos y espacios antes de revisar.
    documentNumber: z
      .string()
      .transform((value) => value.replace(/[.\s]/g, '').toUpperCase())
      .pipe(
        z
          .string()
          .min(1, 'Escribe el número de documento.')
          .regex(/^[A-Z0-9]+$/, 'Solo números y letras, sin puntos ni espacios.'),
      ),
    firstNames: required('Escribe los nombres.'),
    lastNames: required('Escribe los apellidos.'),
    birthDate: required('Escribe la fecha de nacimiento.').refine((value) => {
      const age = ageInYears(value, new Date());
      return age >= 4 && age <= 25;
    }, BIRTH_DATE_MESSAGE),
    genderCode: required('Elige el género.'),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email('Escribe un correo válido, por ejemplo nombre@dominio.com.')),
    phone: optionalText,
    address: optionalText,
    localityId: selectedId('Elige la localidad.'),
    neighborhoodId: selectedId('Elige el barrio.'),
    gradeCode: required('Elige el grado.'),
    groupName: optionalText,
    readyToGraduate: z.boolean().optional(),
  })
  // La casilla se oculta fuera de grado 11, pero puede haber quedado marcada.
  .transform((values) => ({
    ...values,
    readyToGraduate: values.gradeCode === GRADUATION_GRADE && Boolean(values.readyToGraduate),
  }));
