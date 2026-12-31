import type {
  DistrictIndicators,
  DistrictIndicatorsQuery,
  IndicatorsQuery,
  RecalculateIndicatorsResponse,
  SchoolIndicators,
} from '@nexoedu/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDownload, apiFetch } from '@/lib/api/client';
import { toIndicatorsSearch } from './indicators.rules';

/** Indicadores del colegio de la sesión (`GET /indicators/school`). */
export function useSchoolIndicators(query: IndicatorsQuery) {
  return useQuery({
    queryKey: ['indicators', 'school', query],
    queryFn: () => apiFetch<SchoolIndicators>(`/indicators/school?${toIndicatorsSearch(query)}`),
    // Al cambiar de periodo se ven los números anteriores hasta que lleguen los nuevos.
    placeholderData: keepPreviousData,
  });
}

/**
 * Descarga el tablero del colegio en Excel, con el mismo periodo que se ve.
 *
 * @throws {ApiError} Si la API responde con un error (por ejemplo 429 por límite de descargas).
 */
export function downloadSchoolXlsx(query: IndicatorsQuery): Promise<void> {
  return apiDownload(
    `/indicators/school.xlsx?${toIndicatorsSearch(query)}`,
    'indicadores-institucion.xlsx',
  );
}

/** Indicadores del distrito (`GET /indicators/district`, solo superadmin). */
export function useDistrictIndicators(query: DistrictIndicatorsQuery) {
  return useQuery({
    queryKey: ['indicators', 'district', query],
    queryFn: () =>
      apiFetch<DistrictIndicators>(`/indicators/district?${toIndicatorsSearch(query)}`),
    placeholderData: keepPreviousData,
  });
}

/** Lo que le damos al cálculo antes de volver a pedir el tablero. */
export const RECALCULATE_WAIT_MS = 5000;

/**
 * Pide calcular otra vez los indicadores de hoy (`POST /indicators/recalculate`,
 * solo superadmin) y recarga el tablero distrital.
 *
 * La API responde de una vez y calcula por detrás, sin avisar cuando termina.
 * Por eso esperamos un momento antes de recargar.
 *
 * @throws {ApiError} 409 si ya hay un cálculo en curso; 429 si se pide demasiadas veces.
 */
export function useRecalculateIndicators() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await apiFetch<RecalculateIndicatorsResponse>('/indicators/recalculate', { method: 'POST' });
      await new Promise((resolve) => setTimeout(resolve, RECALCULATE_WAIT_MS));
      await queryClient.invalidateQueries({ queryKey: ['indicators', 'district'] });
    },
  });
}

/**
 * Descarga el tablero distrital en Excel, con los mismos filtros que se ven.
 *
 * @throws {ApiError} Si la API responde con un error.
 */
export function downloadDistrictXlsx(query: DistrictIndicatorsQuery): Promise<void> {
  return apiDownload(
    `/indicators/district.xlsx?${toIndicatorsSearch(query)}`,
    'indicadores-distrito.xlsx',
  );
}
