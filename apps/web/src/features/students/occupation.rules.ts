import { OccupationStatus, type OccupationRequest, type StudentDetail } from '@nexoedu/shared';
import { z } from 'zod';

/** Máximo de caracteres del lugar, el mismo de la API. */
export const OCCUPATION_PLACE_MAX = 150;

/** Valores del formulario; los nombres son los de la API para ubicar sus errores. */
export interface OccupationForm {
  status: OccupationStatus | '';
  place: string;
  since: string;
}

/** Llena el formulario con lo último que reportó; si nunca lo hizo, nada marcado. */
export function toOccupationForm(student: StudentDetail): OccupationForm {
  return {
    status: student.occupationStatus ?? '',
    place: student.occupationPlace ?? '',
    since: student.occupationSince ?? '',
  };
}

/** Etiqueta del lugar según lo que hace. */
export function occupationPlaceLabel(status: OccupationForm['status']): string {
  if (status === OccupationStatus.STUDYING) return 'Dónde estudias';
  if (status === OccupationStatus.WORKING) return 'Dónde trabajas';
  return 'Dónde estudias o trabajas';
}

/**
 * Validación de la ocupación. El lugar y la fecha son opcionales.
 *
 * @param today Fecha de hoy en Bogotá, `YYYY-MM-DD`.
 */
export function occupationSchema(today: string): z.ZodType<OccupationForm, OccupationForm> {
  return z.object({
    status: z
      .custom<OccupationForm['status']>()
      .refine((value) => value !== '', 'Elige una opción.'),
    place: z
      .string()
      .trim()
      .refine((value) => value.length <= OCCUPATION_PLACE_MAX, {
        error: (issue) =>
          `Escribe máximo ${OCCUPATION_PLACE_MAX} caracteres (llevas ${String(issue.input).length}).`,
      }),
    since: z.string().refine((value) => value <= today, 'La fecha no puede ser futura.'),
  });
}

/**
 * Cuerpo para la API. Con "Ninguna" el lugar y la fecha van en `null`; si no, la
 * API responde 400.
 */
export function toOccupationRequest(
  status: OccupationStatus,
  { place, since }: OccupationForm,
): OccupationRequest {
  if (status === OccupationStatus.NEITHER) return { status, place: null, since: null };
  return { status, place: place.trim() || null, since: since || null };
}
