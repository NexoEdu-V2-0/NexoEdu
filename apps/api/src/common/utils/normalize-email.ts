/** Devuelve el correo en el formato que usa la restricción de unicidad de usuarios. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
