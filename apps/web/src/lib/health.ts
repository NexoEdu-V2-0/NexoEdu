/** Estado que devuelve GET /health de la API. */
export interface HealthStatus {
  api: string;
  database: string;
}

/**
 * Consulta GET /api/health. Si la API no responde, devolvemos un estado que se
 * pueda mostrar en pantalla en vez de lanzar un error.
 *
 * Recibe `fetchFn` solo para poder probarla sin red; en la app se usa el fetch normal.
 */
export async function getHealth(fetchFn: typeof fetch = fetch): Promise<HealthStatus> {
  try {
    // Damos un minuto de margen porque Render gratis se duerme y tarda en despertar.
    const response = await fetchFn('/api/health', { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) {
      return { api: `error HTTP ${response.status}`, database: 'desconocido' };
    }
    return (await response.json()) as HealthStatus;
  } catch {
    return { api: 'no responde', database: 'desconocido' };
  }
}
