import { OccupationStatus, type OccupationRequest, type StudentDetail } from '@nexoedu/shared';
import { z } from 'zod';

/** Máximo de caracteres del lugar, el mismo de la API. */
export const OCCUPATION_PLACE_MAX = 150;

/** Valores del formulario; los nombres son los de la API para ubicar sus errores. */
export interface OccupationForm {
  status: OccupationStatus | '';
  studyPlace: string;
  studySince: string;
  workPlace: string;
  workSince: string;
}

/**
 * Las dos parejas de lugar y fecha, y con qué estados se pide cada una. Las usan la
 * tarjeta del perfil y el diálogo de campaña.
 */
export const OCCUPATION_PAIRS = [
  {
    place: 'studyPlace',
    since: 'studySince',
    placeLabel: 'Dónde estudias',
    sinceLabel: 'Desde cuándo estudias',
    statuses: [OccupationStatus.STUDYING, OccupationStatus.BOTH],
  },
  {
    place: 'workPlace',
    since: 'workSince',
    placeLabel: 'Dónde trabajas',
    sinceLabel: 'Desde cuándo trabajas',
    statuses: [OccupationStatus.WORKING, OccupationStatus.BOTH],
  },
] as const;

/** Las parejas que se piden con esa situación; ninguna si no ha elegido o es "Ninguna". */
export function occupationPairs(status: OccupationStatus | '') {
  return OCCUPATION_PAIRS.filter((pair) =>
    (pair.statuses as readonly (OccupationStatus | '')[]).includes(status),
  );
}

/** Llena el formulario con lo último que reportó; si nunca lo hizo, nada marcado. */
export function toOccupationForm(student: StudentDetail): OccupationForm {
  return {
    status: student.occupationStatus ?? '',
    studyPlace: student.studyPlace ?? '',
    studySince: student.studySince ?? '',
    workPlace: student.workPlace ?? '',
    workSince: student.workSince ?? '',
  };
}

/**
 * Validación de la ocupación. Los lugares y las fechas son opcionales, y solo se
 * revisa la pareja que se ve: un error en una oculta no dejaría guardar.
 *
 * @param today Fecha de hoy en Bogotá, `YYYY-MM-DD`.
 */
export function occupationSchema(today: string): z.ZodType<OccupationForm, OccupationForm> {
  return z
    .object({
      status: z
        .custom<OccupationForm['status']>()
        .refine((value) => value !== '', 'Elige una opción.'),
      studyPlace: z.string().trim(),
      studySince: z.string(),
      workPlace: z.string().trim(),
      workSince: z.string(),
    })
    .superRefine((values, context) => {
      for (const { place, since } of occupationPairs(values.status)) {
        const { length } = values[place];
        if (length > OCCUPATION_PLACE_MAX) {
          context.addIssue({
            code: 'custom',
            path: [place],
            message: `Escribe máximo ${OCCUPATION_PLACE_MAX} caracteres (llevas ${length}).`,
          });
        }
        if (values[since] > today) {
          context.addIssue({
            code: 'custom',
            path: [since],
            message: 'La fecha no puede ser futura.',
          });
        }
      }
    });
}

/**
 * Cuerpo para la API. La pareja que no corresponde a la situación va en `null`;
 * si no, la API responde 400.
 */
export function toOccupationRequest(
  status: OccupationStatus,
  values: OccupationForm,
): OccupationRequest {
  const request: OccupationRequest = {
    status,
    studyPlace: null,
    studySince: null,
    workPlace: null,
    workSince: null,
  };
  for (const { place, since } of occupationPairs(status)) {
    request[place] = values[place].trim() || null;
    request[since] = values[since] || null;
  }
  return request;
}
