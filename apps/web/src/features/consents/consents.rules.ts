import { ConsentGivenBy, type ConsentGuardian, type ConsentRequest } from '@nexoedu/shared';

/** Valores del formulario de `/consent`. Los del acudiente solo se usan si es menor. */
export interface ConsentFormValues {
  accepted: boolean;
  guardian: ConsentGuardian;
}

/** Formulario vacío: los datos del acudiente no se precargan (guia-frontend.md §5.6). */
export const EMPTY_CONSENT_FORM: ConsentFormValues = {
  accepted: false,
  guardian: { fullName: '', documentTypeCode: '', documentNumber: '', relationship: '' },
};

/**
 * Arma el cuerpo de `POST /consents` según la edad.
 *
 * La API exige `GUARDIAN` con los datos del acudiente para un menor y
 * `STUDENT` **sin** `guardian` para un mayor; si mandamos de más, responde 400.
 *
 * @param values Lo que llenó la persona.
 * @param requiresGuardianConsent `true` si el estudiante es menor de 18.
 * @returns El {@link ConsentRequest} listo para enviar.
 */
export function toConsentRequest(
  values: ConsentFormValues,
  requiresGuardianConsent: boolean,
): ConsentRequest {
  if (!requiresGuardianConsent) return { givenBy: ConsentGivenBy.STUDENT };
  const { fullName, documentTypeCode, documentNumber, relationship } = values.guardian;
  return {
    givenBy: ConsentGivenBy.GUARDIAN,
    guardian: {
      fullName: fullName.trim(),
      documentTypeCode,
      documentNumber: documentNumber.trim(),
      relationship: relationship.trim(),
    },
  };
}

/**
 * Primer nombre del estudiante para los textos del acudiente ("los datos de
 * Valentina"). Sale de `SessionUser.displayName`; si no llega, se usa una
 * frase neutra.
 *
 * @param displayName Nombre de la sesión, por ejemplo "Valentina Rojas".
 * @returns "Valentina", o "el estudiante" si no hay nombre.
 */
export function studentFirstName(displayName: string | null | undefined): string {
  const first = displayName?.trim().split(/\s+/)[0];
  return first || 'el estudiante';
}

/**
 * Fecha corta "10/12/2026" con la fecha de Bogotá (la API manda UTC).
 *
 * @param iso Fecha en ISO 8601.
 */
export function formatPolicyDate(iso: string): string {
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Bogota',
  }).format(new Date(iso));
}
