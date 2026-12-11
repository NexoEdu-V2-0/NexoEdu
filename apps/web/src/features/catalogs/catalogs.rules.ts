import type { Neighborhood } from '@nexoedu/shared';

/**
 * Filtra los barrios de una localidad, para el selector localidad → barrio.
 *
 * @param neighborhoods Todos los barrios del catálogo.
 * @param localityId Localidad elegida; sin localidad no se muestra ningún barrio.
 * @returns Los barrios de esa localidad, ordenados por nombre.
 */
export function neighborhoodsByLocality(
  neighborhoods: Neighborhood[],
  localityId: number | null | undefined,
): Neighborhood[] {
  if (localityId == null) return [];
  return neighborhoods
    .filter((neighborhood) => neighborhood.localityId === localityId)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
