/**
 * Indica si la persona aún no cumple 18 años.
 * @param birthDate Fecha de nacimiento en formato YYYY-MM-DD.
 * @param today Fecha de referencia en Bogotá en formato YYYY-MM-DD.
 * @returns true si todavía es menor de edad.
 */
export function isMinorOn(birthDate: string, today: string): boolean {
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return years < 18 || (years === 18 && today.slice(5) < birthDate.slice(5));
}
