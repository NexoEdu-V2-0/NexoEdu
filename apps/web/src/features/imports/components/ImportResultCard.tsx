import type { ImportBatchSummary } from '@nexoedu/shared';
import { CircleCheck } from 'lucide-react';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { pluralize } from '../imports.rules';
import { ImportStepCard } from './ImportStepCard';

/**
 * Resultado de una carga importada, visto desde el historial: cuántos
 * estudiantes se guardaron, nuevos contra actualizados y, si la API lo manda
 * (pendiente back de HU-40), cuántas invitaciones salieron.
 *
 * @param batch Lote en `IMPORTED`.
 */
export function ImportResultCard({ batch }: { batch: ImportBatchSummary }) {
  const sent = batch.invitationsSent;
  const sentPercent = batch.newCount > 0 && sent != null ? (sent / batch.newCount) * 100 : 0;

  return (
    <ImportStepCard title="Resultado">
      <div className="flex items-center gap-3">
        <CircleCheck className="size-8 shrink-0 text-baq-green-500" aria-hidden="true" />
        <div>
          <p className="font-brand text-2xl leading-tight font-semibold">
            {pluralize(batch.importedCount, 'estudiante', 'estudiantes')}
          </p>
          <p className="mt-0.5 text-text-secondary">procesados en esta carga</p>
        </div>
      </div>

      <div
        role="img"
        aria-label={`${pluralize(batch.newCount, 'nuevo', 'nuevos')} y ${pluralize(batch.updateCount, 'actualizado', 'actualizados')}`}
        className="flex h-3.5 overflow-hidden rounded-full bg-border-subtle"
      >
        <span className="bg-baq-green-500" style={{ flexGrow: batch.newCount }} />
        <span className="bg-baq-blue-400" style={{ flexGrow: batch.updateCount }} />
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-2">
        <Legend dotClassName="bg-baq-green-500" value={batch.newCount} label="nuevos" />
        <Legend dotClassName="bg-baq-blue-400" value={batch.updateCount} label="actualizados" />
        <Legend dotClassName="bg-danger-700" value={batch.errorCount} label="con errores" />
      </ul>

      {sent != null ? (
        <div className="flex flex-col gap-2">
          <div className="flex justify-between gap-3 font-semibold">
            <span>Invitaciones</span>
            <span className="text-baq-green-700">
              {sent} de {batch.newCount} enviadas
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Invitaciones enviadas"
            aria-valuemin={0}
            aria-valuemax={batch.newCount}
            aria-valuenow={sent}
            className="h-2.5 overflow-hidden rounded-full bg-border-subtle"
          >
            <div className="h-full bg-baq-green-500" style={{ width: `${sentPercent}%` }} />
          </div>
        </div>
      ) : null}

      <div>
        <Link to="/admin/students" className={cn(buttonVariants({ size: 'lg' }))}>
          Ver estudiantes
        </Link>
      </div>
    </ImportStepCard>
  );
}

function Legend({
  dotClassName,
  value,
  label,
}: {
  dotClassName: string;
  value: number;
  label: string;
}) {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-full', dotClassName)} />
      <span>
        <strong>{value.toLocaleString('es-CO')}</strong>{' '}
        <span className="text-text-secondary">{label}</span>
      </span>
    </li>
  );
}
