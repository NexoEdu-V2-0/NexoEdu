import type { FieldChange } from '@nexoedu/shared';

/**
 * Convierte un valor de un campo del estudiante a texto para compararlo y guardarlo.
 * Vacío, solo espacios, null y undefined cuentan igual (null); las fechas van como
 * YYYY-MM-DD; números y booleanos se pasan a texto.
 * @param value Valor del campo tal como viene de la base o del formulario.
 * @returns El texto normalizado, o null si el campo está vacío.
 */
export function normalizeValue(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  // Ojo: el campo guarda solo la fecha, así que ignoramos la hora. Dos objetos
  // Date distintos con el mismo día no son un cambio.
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (typeof value === 'string') return value.trim() === '' ? null : value;
  return String(value);
}

/**
 * Compara dos versiones de un estudiante y devuelve solo los campos que cambiaron.
 * @param before Estudiante antes del cambio.
 * @param after Estudiante después del cambio.
 * @param fields Campos que se comparan; el resto se ignora. Define el orden del resultado.
 * @returns Un cambio por cada campo cuyo valor normalizado es distinto; [] si no hay ninguno.
 */
export function diffStudent<T extends object>(
  before: T,
  after: T,
  fields: readonly (keyof T & string)[],
): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const field of fields) {
    const oldValue = normalizeValue(before[field]);
    const newValue = normalizeValue(after[field]);
    if (oldValue !== newValue) changes.push({ field, oldValue, newValue });
  }
  return changes;
}
