import { CONSENT_POLICY_MAX_LENGTH, type UpdateConsentPolicyRequest } from '@nexoedu/shared';
import { z } from 'zod';
import type { ConsentFormValues } from './consents.rules';

// Igual que el documento del estudiante: solo dígitos y letras (AGENTS.md §6).
const DOCUMENT_NUMBER = /^[A-Za-z0-9]+$/;

const accepted = z.boolean().refine((value) => value, 'Debes aceptar la política para continuar.');

/** Datos obligatorios del acudiente de un menor (autorización de datos y "Mis trámites"). */
export const guardianSchema = z.object({
  fullName: z.string().trim().min(1, 'Escribe el nombre completo del acudiente.'),
  documentTypeCode: z.string().min(1, 'Elige el tipo de documento.'),
  documentNumber: z
    .string()
    .trim()
    .min(1, 'Escribe el número de documento.')
    .regex(DOCUMENT_NUMBER, 'Solo números y letras, sin puntos ni espacios.'),
  relationship: z.string().trim().min(1, 'Escribe el parentesco con el estudiante.'),
});

// Para un mayor de edad los campos del acudiente no se muestran ni se validan.
export const looseGuardian = z.object({
  fullName: z.string(),
  documentTypeCode: z.string(),
  documentNumber: z.string(),
  relationship: z.string(),
});

/**
 * Validación de `/consent` (vistas ConsMayor y ConsMenorErrores).
 *
 * @param requiresGuardianConsent `true` si el estudiante es menor: entonces
 *   los datos del acudiente son obligatorios.
 */
export function consentSchema(
  requiresGuardianConsent: boolean,
): z.ZodType<ConsentFormValues, ConsentFormValues> {
  return z.object({
    accepted,
    guardian: requiresGuardianConsent ? guardianSchema : looseGuardian,
  });
}

/**
 * Validación del texto de la política que publica el admin. El máximo sale
 * de shared, igual que en el DTO de la API.
 */
export const policySchema: z.ZodType<UpdateConsentPolicyRequest, UpdateConsentPolicyRequest> =
  z.object({
    content: z
      .string()
      .refine((value) => value.trim().length > 0, 'Escribe el texto de la política.')
      .refine(
        (value) => value.length <= CONSENT_POLICY_MAX_LENGTH,
        `El texto no puede pasar de ${CONSENT_POLICY_MAX_LENGTH.toLocaleString('es-CO')} caracteres.`,
      ),
  });
