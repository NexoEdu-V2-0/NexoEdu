import type { CatalogsResponse } from '@nexoedu/shared';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';

// Los catálogos casi nunca cambian (solo con un seed nuevo), así que los
// pedimos una vez por sesión y no volvemos a molestar a la API.
const ONE_HOUR_MS = 60 * 60 * 1000;

/**
 * Trae los catálogos de `GET /catalogs` (localidades, barrios, tipos de
 * documento, géneros y grados) con TanStack Query.
 *
 * @returns El estado de la consulta; `data` es el {@link CatalogsResponse}.
 */
export function useCatalogs() {
  return useQuery({
    queryKey: ['catalogs'],
    queryFn: () => apiFetch<CatalogsResponse>('/catalogs'),
    staleTime: ONE_HOUR_MS,
  });
}
