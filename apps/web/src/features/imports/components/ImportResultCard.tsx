import type { ImportBatchSummary } from '@nexoedu/shared';
import { CircleCheck } from 'lucide-react';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { importedBreakdown, pluralize, updatedStudents } from '../imports.rules';
import { ImportStepCard } from './ImportStepCard';
import { HideInSupport } from '@/features/support/components/HideInSupport';
import { RetryInvitationsButton } from './RetryInvitationsButton';

/**
 * Resultado de una carga importada, visto desde el historial: cuántos
 * estudiantes se guardaron, cuántos eran nuevos, cuántos cambiaron y cuántas
 * invitaciones salieron.
 *
 * @param batch Lote en `IMPORTED`.
 */
export function ImportResultCard({ batch }: { batch: ImportBatchSummary }) {
  const updated = updatedStudents(batch);
  const unchanged = batch.unchangedCount ?? 0;
  const sent = batch.invitationsSent ?? 0;
  // No es lo mismo que `newCount`: las que ya no hacían falta no cuentan.
  const total = batch.invitationsTotal ?? 0;
  const pending = batch.invitationsPending ?? 0;
  const failed = batch.invitationsFailed ?? 0;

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
        aria-label={importedBreakdown(batch)}
        className="flex h-3.5 overflow-hidden rounded-full bg-border-subtle"
      >
        <span className="bg-baq-green-500" style={{ flexGrow: batch.newCount }} />
        <span className="bg-baq-blue-400" style={{ flexGrow: updated }} />
        <span className="bg-text-muted" style={{ flexGrow: unchanged }} />
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-2">
        <Legend dotClassName="bg-baq-green-500" value={batch.newCount} label="nuevos" />
        <Legend dotClassName="bg-baq-blue-400" value={updated} label="actualizados" />
        {unchanged > 0 ? (
          <Legend dotClassName="bg-text-muted" value={unchanged} label="sin cambios" />
        ) : null}
        <Legend dotClassName="bg-danger-700" value={batch.errorCount} label="con errores" />
      </ul>

      {total > 0 ? (
        <div className="flex flex-col gap-2">
          <div className="flex justify-between gap-3 font-semibold">
            <span>Invitaciones</span>
            <span className="text-baq-green-700">
              {sent} de {total} enviadas
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Invitaciones enviadas"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={sent}
            className="h-2.5 overflow-hidden rounded-full bg-border-subtle"
          >
            <div
              className="h-full bg-baq-green-500"
              style={{ width: `${(sent / total) * 100}%` }}
            />
          </div>
          {pending > 0 ? <p className="text-sm text-text-muted">{pending} en espera</p> : null}
          {failed > 0 ? (
            <p className="text-sm text-danger-700">{failed} sin poder enviarse.</p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2.5">
        <HideInSupport>
          <RetryInvitationsButton batch={batch} />
        </HideInSupport>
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
