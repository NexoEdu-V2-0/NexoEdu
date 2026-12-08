/**
 * Página de inicio provisional: muestra si la API y la base de datos responden.
 * Sirve para comprobar que el despliegue (web -> API -> base) funciona de punta a punta.
 */

// Se genera en cada petición (no en el build) para leer API_URL y el estado actual.
export const dynamic = 'force-dynamic';

/** Estado que se muestra en pantalla. */
interface Status {
  api: string;
  database: string;
}

/** Consulta GET /health de la API. Si no responde, lo indica sin romper la página. */
async function getStatus(): Promise<Status> {
  const apiUrl = process.env.API_URL;
  if (!apiUrl) {
    return { api: 'sin configurar (falta API_URL)', database: 'desconocido' };
  }

  try {
    // El plan gratis de Render tarda ~1 minuto en despertar la API: damos margen.
    const response = await fetch(`${apiUrl}/health`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) {
      return { api: `error HTTP ${response.status}`, database: 'desconocido' };
    }
    return (await response.json()) as Status;
  } catch {
    return { api: 'no responde', database: 'desconocido' };
  }
}

export default async function HomePage() {
  const status = await getStatus();

  return (
    <main>
      <h1>NexoEdu v2</h1>
      <p>Entorno de pruebas</p>
      <ul>
        <li>API: {status.api}</li>
        <li>Base de datos: {status.database}</li>
      </ul>
    </main>
  );
}
