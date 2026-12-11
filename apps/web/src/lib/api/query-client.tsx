import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { shouldRetry } from './query-retry';

// Un solo QueryClient para toda la app: guarda en caché lo que pedimos a la API.
// shouldRetry vive en su propio archivo porque este solo debe exportar componentes
// (si no, el recargado en caliente de Vite deja de funcionar aquí).
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: shouldRetry },
  },
});

/**
 * Envuelve la app con el QueryClient para que los hooks de
 * `features/<dominio>/api.ts` puedan usar TanStack Query.
 *
 * @param props.children La app.
 */
export function AppQueryProvider({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
