import { Skeleton } from '@/components/ui/skeleton';

/** Lo que se ve mientras la app recupera la sesión al cargar (refresh inicial). */
export function SessionLoading() {
  return (
    <div className="flex min-h-dvh items-center justify-center p-4" aria-label="Cargando sesión">
      <Skeleton className="h-32 w-full max-w-sm" />
    </div>
  );
}
