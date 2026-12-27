/**
 * Iniciales de un colegio para su avatar: la primera letra de cada una de las
 * dos últimas palabras («Colegio Distrital Los Andes» → «LA», «IED Rebolo» → «IR»).
 * Se toman las últimas porque las primeras suelen ser «Colegio» o «IED».
 *
 * @param name Nombre del colegio.
 * @returns Una o dos letras en mayúscula; vacío si el nombre está vacío.
 */
export function schoolInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words
    .slice(-2)
    .map((word) => word.charAt(0))
    .join('')
    .toLocaleUpperCase('es-CO');
}

/**
 * Iniciales de una persona para su avatar: la primera letra del primer nombre y
 * la del primer apellido («Daniela» + «Ariza Molina» → «DA»).
 *
 * @param firstNames Nombres.
 * @param lastNames Apellidos.
 * @returns Hasta dos letras en mayúscula.
 */
export function personInitials(firstNames: string, lastNames: string): string {
  return `${firstNames.trim().charAt(0)}${lastNames.trim().charAt(0)}`.toLocaleUpperCase('es-CO');
}
