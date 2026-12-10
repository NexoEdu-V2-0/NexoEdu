/**
 * Roles de usuario en NexoEdu v2 (ADR 0004: solo colegios, sin docentes ni padres).
 *
 * `SUPER_ADMIN` es global (no depende de ningún colegio); `INSTITUTION_ADMIN` y
 * `STUDENT` dependen de la membresía activa del usuario en un colegio. Egresado
 * es un estado del estudiante (`StudentStatus`), no un rol aparte.
 */
export const Role = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  INSTITUTION_ADMIN: 'INSTITUTION_ADMIN',
  STUDENT: 'STUDENT',
} as const;

/** Tipo de los valores posibles de {@link Role}. */
export type Role = (typeof Role)[keyof typeof Role];
