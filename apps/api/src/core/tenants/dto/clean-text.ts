import { formatPersonName, formatSchoolName } from '../../../common/utils/format-name';

/** Quita espacios de los extremos y junta los repetidos ("IED   Prueba " → "IED Prueba"). */
export function cleanText({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;
}

/** Para el nombre del colegio: además de limpiar espacios, arregla las mayúsculas. */
export function schoolName({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? formatSchoolName(value) : value;
}

/** Para el nombre del rector: queda con el mismo formato que los demás nombres de personas. */
export function principalName({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? formatPersonName(value) : value;
}
