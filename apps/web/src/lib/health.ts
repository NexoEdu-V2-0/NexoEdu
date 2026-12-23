import { ApiError, apiFetch } from './api/client';

/** Resultado de la consulta para mostrar en la web. */
export interface HealthStatus {
  status: string;
  db: string;
}

/** Devuelve el estado de la API y la base, o un diagnóstico si no se pudo comprobar. */
export async function getHealth(): Promise<HealthStatus> {
  try {
    // Render puede tardar en despertar tras un periodo de inactividad.
    const result = await apiFetch<HealthStatus>('/health', { signal: AbortSignal.timeout(60_000) });
    if (result.status === 'ok' && result.db === 'up') {
      return result;
    }
    return { status: 'respuesta inválida', db: 'desconocido' };
  } catch (error) {
    const status = error instanceof ApiError ? `error HTTP ${error.status}` : 'no responde';
    return { status, db: 'desconocido' };
  }
}
