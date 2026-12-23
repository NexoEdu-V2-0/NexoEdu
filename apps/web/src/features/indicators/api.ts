import type { IndicatorsQuery, SchoolIndicators } from '@nexoedu/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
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
 * Descarga el tablero del colegio en CSV, con el mismo periodo que se ve.
 *
 * @throws {ApiError} Si la API responde con un error (por ejemplo 429 por límite de descargas).
 */
export function downloadSchoolCsv(query: IndicatorsQuery): Promise<void> {
  return apiDownload(
    `/indicators/school.csv?${toIndicatorsSearch(query)}`,
    'indicadores-colegio.csv',
  );
}
