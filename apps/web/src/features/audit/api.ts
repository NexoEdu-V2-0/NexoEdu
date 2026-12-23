import type { AuditLogItem, ListAuditLogsQuery, PageResult } from '@nexoedu/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';
import { isRangeInverted } from './audit.rules';

/**
 * Trae una página de la auditoría (`GET /audit-logs`), de lo más reciente a lo
 * más antiguo.
 *
 * @param params Página, tamaño y filtros (colegio, acción y días de Bogotá).
 * @throws {ApiError} Si la API responde con un error.
 */
export async function fetchAuditLogs(
  params: ListAuditLogsQuery,
): Promise<PageResult<AuditLogItem>> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) query.set(key, String(value));
  }
  return apiFetch<PageResult<AuditLogItem>>(`/audit-logs?${query}`);
}

/**
 * Hook de la auditoría. Mientras llega la página nueva deja ver la anterior.
 * Siempre vuelve a consultar al entrar, porque cada acción agrega registros.
 */
export function useAuditLogs(params: ListAuditLogsQuery) {
  return useQuery({
    queryKey: ['audit-logs', params],
    queryFn: () => fetchAuditLogs(params),
    placeholderData: keepPreviousData,
    staleTime: 0,
    // Con las fechas al revés la API responde 400; la pantalla ya lo explica.
    enabled: !isRangeInverted(params),
  });
}
