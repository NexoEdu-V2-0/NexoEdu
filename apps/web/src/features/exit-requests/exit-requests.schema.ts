import {
  EXIT_REQUEST_TEXT_MAX_LENGTH,
  ExitRequestKind,
  type RejectExitRequest,
  type WithdrawStudentRequest,
} from '@nexoedu/shared';
import { z } from 'zod';
import { guardianSchema, looseGuardian } from '@/features/consents/consents.schema';
import type { ExitRequestFormValues } from './exit-requests.rules';

function requiredText(message: string) {
  return z
    .string()
    .trim()
    .min(1, message)
    .max(
      EXIT_REQUEST_TEXT_MAX_LENGTH,
      `Escribe máximo ${EXIT_REQUEST_TEXT_MAX_LENGTH} caracteres.`,
    );
}

const kind = z.enum(ExitRequestKind);

/**
 * Validación de la solicitud del estudiante.
 *
 * @param requiresGuardian `true` si es menor: los datos del acudiente son obligatorios.
 */
export function exitRequestSchema(
  requiresGuardian: boolean,
): z.ZodType<ExitRequestFormValues, ExitRequestFormValues> {
  return z.object({
    kind,
    reason: requiredText('Escribe el motivo.'),
    guardian: requiresGuardian ? guardianSchema : looseGuardian,
  });
}

/** Validación del retiro que hace el colegio desde la ficha. */
export const withdrawSchema: z.ZodType<WithdrawStudentRequest, WithdrawStudentRequest> = z.object({
  kind,
  reason: requiredText('Escribe el motivo.'),
});

/** Validación de la respuesta cuando el colegio rechaza. */
export const rejectSchema: z.ZodType<RejectExitRequest, RejectExitRequest> = z.object({
  note: requiredText('Escribe por qué no la aceptas.'),
});
