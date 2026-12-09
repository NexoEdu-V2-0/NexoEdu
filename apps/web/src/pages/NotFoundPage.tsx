import { Link } from 'react-router';

/** Se muestra cuando la ruta no existe. */
export function NotFoundPage() {
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', margin: '2rem' }}>
      <h1>Página no encontrada</h1>
      <Link to="/">Volver al inicio</Link>
    </main>
  );
}
