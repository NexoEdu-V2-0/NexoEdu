/** Quién puede dar el consentimiento desde la cuenta del estudiante. */
export const ConsentGivenBy = {
  STUDENT: 'STUDENT',
  GUARDIAN: 'GUARDIAN',
} as const;

/** Valores del enum de consentimiento del colegio. */
export type ConsentGivenBy = (typeof ConsentGivenBy)[keyof typeof ConsentGivenBy];

/** Datos requeridos del acudiente cuando el estudiante es menor de edad. */
export interface ConsentGuardian {
  /** Nombre completo del acudiente. */
  fullName: string;
  /** Código del tipo de documento del acudiente en el catálogo document_types. */
  documentTypeCode: string;
  /** Número del documento del acudiente. */
  documentNumber: string;
  /** Parentesco del acudiente con el estudiante. */
  relationship: string;
}

/** Aceptación del estudiante mayor de edad o del acudiente de un menor. */
export interface ConsentRequest {
  givenBy: ConsentGivenBy;
  guardian?: ConsentGuardian;
}

/** Estado del estudiante autenticado frente a la política vigente. */
export interface ConsentStatus {
  /** Indica si falta aceptar la versión vigente, igual que en la sesión. */
  mustConsent: boolean;
  /** Indica si la aceptación debe darla el acudiente. */
  requiresGuardianConsent: boolean;
}

/** Versión vigente de la política que se muestra antes de pedir la aceptación. */
export interface CurrentConsentPolicy {
  /** Identificador de la versión de la política que se acepta. */
  version: string;
  /** Texto plano de la política, con sus saltos de línea. */
  content: string;
  /** Fecha y hora de publicación en ISO 8601 UTC. */
  publishedAt: string;
  /**
   * `true` si es el texto base que puso NexoEdu (`base-2026-12`) y el colegio
   * todavía no publica el suyo. La pantalla del admin muestra el badge
   * "Texto base sin revisar". Opcional: pendiente back (HU-31F); si no llega,
   * la web no muestra el badge.
   */
  isBaseText?: boolean;
}

/**
 * Largo máximo del texto de la política de un colegio, en caracteres.
 * Lo usan el DTO de la API y el formulario de la web, así los dos rechazan
 * el mismo texto y nadie tiene que copiar el número.
 */
export const CONSENT_POLICY_MAX_LENGTH = 20_000;

/** Solicitud para publicar una nueva versión de la política del colegio. */
export interface UpdateConsentPolicyRequest {
  /** Texto plano de la política, con un máximo de `CONSENT_POLICY_MAX_LENGTH` caracteres. */
  content: string;
}
