/** Quita espacios de los extremos y junta los repetidos ("IED   Prueba " → "IED Prueba"). */
export function cleanText({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;
}
