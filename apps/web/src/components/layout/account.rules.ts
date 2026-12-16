/**
 * Dos iniciales para el avatar: de "Valentina Rojas" sale "VR"; de un correo,
 * las dos primeras letras de lo que va antes de la arroba.
 *
 * @param text Nombre o correo de la persona.
 * @returns Iniciales en mayúsculas (o "U" si no hay letras).
 */
export function accountInitials(text: string): string {
  const base = text.split('@')[0] ?? '';
  const parts = base
    .replace(/[^\p{L}\p{N}]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const first = parts[0]?.[0] ?? 'U';
  const second = parts[1]?.[0] ?? parts[0]?.[1] ?? '';
  return `${first}${second}`.toUpperCase();
}
