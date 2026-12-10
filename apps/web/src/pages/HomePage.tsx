import { useQuery } from '@tanstack/react-query';
import { getHealth } from '@/services/health';

/**
 * Página de inicio provisional: muestra si la API y la base de datos responden.
 * Sirve para comprobar que el despliegue (web -> API -> base) funciona de punta a punta.
 */
export function HomePage() {
  const { data, isPending } = useQuery({
    queryKey: ['health'],
    queryFn: () => getHealth(),
    // getHealth ya convierte los fallos en un estado legible, no hace falta reintentar.
    retry: false,
  });

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', margin: '2rem' }}>
      <h1>NexoEdu v2</h1>
      <p>Entorno de pruebas</p>
      {isPending ? (
        // Render gratis tarda cerca de un minuto en despertar la API la primera vez.
        <p>Consultando la API… (puede tardar hasta un minuto)</p>
      ) : (
        <ul>
          <li>API: {data?.api}</li>
          <li>Base de datos: {data?.database}</li>
        </ul>
      )}
    </main>
  );
}
