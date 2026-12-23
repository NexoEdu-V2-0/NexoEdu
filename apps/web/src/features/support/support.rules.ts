import {
  CONTEXTUAL_ACCESS_REASON_MAX_LENGTH as MAX,
  CONTEXTUAL_ACCESS_REASON_MIN_LENGTH as MIN,
  type OpenContextualAccessRequest,
} from '@nexoedu/shared';
import { z } from 'zod';

const REASON_MESSAGE = `El motivo debe tener entre ${MIN} y ${MAX} caracteres.`;

/** Motivo del acceso. Los espacios de los extremos no cuentan, igual que en la API. */
export const supportReasonSchema: z.ZodType<
  OpenContextualAccessRequest,
  OpenContextualAccessRequest
> = z.object({
  reason: z.string().trim().min(MIN, REASON_MESSAGE).max(MAX, REASON_MESSAGE),
});

/** Desde cuántos segundos el aviso se pone rojo. */
export const EXPIRING_SECONDS = 5 * 60;

/** Segundos que le quedan al acceso; nunca menos de 0. */
export function secondsLeft(expiresAt: string, now: Date): number {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - now.getTime()) / 1000));
}

/** Tiempo como `24:13`. */
export function formatCountdown(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
