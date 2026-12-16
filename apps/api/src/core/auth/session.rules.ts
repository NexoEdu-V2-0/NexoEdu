// Partículas de los apellidos compuestos ("De la Hoz", "Del Río"): se quedan pegadas
// a la palabra que sigue para no cortar el apellido en "De".
const NAME_PARTICLES = new Set(['de', 'del', 'la', 'las', 'los', 'y']);

/** Primera palabra de un nombre, con sus partículas si empieza por una. */
function firstWord(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const taken: string[] = [];
  for (const word of words) {
    taken.push(word);
    if (!NAME_PARTICLES.has(word.toLowerCase())) break;
  }
  return taken.join(' ');
}

/**
 * Nombre corto para la tarjeta de la cuenta: el primer nombre y el primer apellido,
 * como en el diseño ("Valentina Rojas" para "Valentina Sofía" y "Rojas Pérez").
 * @param firstNames nombres del estudiante.
 * @param lastNames apellidos del estudiante.
 * @returns el nombre corto, o null si no hay nada que mostrar.
 */
export function toDisplayName(firstNames: string, lastNames: string): string | null {
  const name = [firstWord(firstNames), firstWord(lastNames)].filter(Boolean).join(' ');
  return name || null;
}
