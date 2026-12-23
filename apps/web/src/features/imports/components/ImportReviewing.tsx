import { LoaderCircle } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { pluralize } from '../imports.rules';
import { ImportProgressBar } from './ImportProgressBar';
import { ImportStepCard } from './ImportStepCard';

/**
 * Paso 3 mientras la API revisa el archivo: spinner, nombre del archivo y la
 * barra de avance, o líneas de carga si aún no se sabe el avance.
 *
 * @param fileName Archivo que se está revisando.
 * @param totalRows Filas del archivo, si ya se saben.
 * @param progress Avance de 0 a 100; mientras el archivo se sube todavía no hay.
 */
export function ImportReviewing({
  fileName,
  totalRows,
  progress,
}: {
  fileName: string;
  totalRows?: number;
  progress?: number;
}) {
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
      {progress === undefined ? (
        <div className="flex flex-col gap-2.5" aria-hidden="true">
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-[86%]" />
          <Skeleton className="h-3.5 w-[92%]" />
          <Skeleton className="h-3.5 w-[64%]" />
        </div>
      ) : (
        <ImportProgressBar label="Avance de la revisión" progress={progress} />
      )}
    </ImportStepCard>
  );
}
