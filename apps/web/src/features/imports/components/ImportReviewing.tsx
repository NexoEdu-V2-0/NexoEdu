import { LoaderCircle } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { pluralize } from '../imports.rules';
import { ImportStepCard } from './ImportStepCard';

/**
 * Paso 3 mientras la API revisa el archivo: spinner, nombre del archivo y
 * líneas de carga.
 *
 * @param fileName Archivo que se está revisando.
 * @param totalRows Filas del archivo, si ya se saben (en S2 la API aún no las dice).
 */
export function ImportReviewing({ fileName, totalRows }: { fileName: string; totalRows?: number }) {
  return (
    <ImportStepCard step={3} title="Revisa">
      <div role="status" className="flex items-center gap-3.5">
        <LoaderCircle
          className="size-7 shrink-0 animate-spin text-baq-blue-600"
          aria-hidden="true"
        />
        <div>
          <p className="font-semibold wrap-anywhere">Revisando {fileName}…</p>
          <p className="mt-0.5 leading-normal text-text-secondary">
            {totalRows
              ? `Estamos comprobando las ${pluralize(totalRows, 'fila', 'filas')}.`
              : 'Estamos comprobando todas las filas.'}{' '}
            No hace falta cerrar la página.
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2.5" aria-hidden="true">
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-[86%]" />
        <Skeleton className="h-3.5 w-[92%]" />
        <Skeleton className="h-3.5 w-[64%]" />
      </div>
    </ImportStepCard>
  );
}
