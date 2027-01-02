import type { CampaignStage } from '@nexoedu/shared';
import { Check, ExternalLink } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { stageDateLabel, stageProgress, type StageProgress } from '../stages.rules';

const MARKS: Record<StageProgress, string> = {
  DONE: 'bg-baq-green-600 text-white',
  CURRENT: 'bg-baq-blue-600 text-white ring-3 ring-baq-yellow-500',
  UPCOMING: 'border-2 border-border-strong bg-white text-text-secondary',
};

/**
 * Etapas de la campaña en orden, como el rastreo de un pedido. La ven igual el
 * estudiante, la institución y la Alcaldía.
 */
export function StageTimeline({ stages }: { stages: CampaignStage[] }) {
  return (
    <ol className="flex flex-col">
      {stages.map((stage, index) => {
        const progress = stageProgress(stages, index);
        const current = progress === 'CURRENT';
        return (
          <li
            key={index}
            aria-current={current ? 'step' : undefined}
            className="relative flex gap-3 pb-6 last:pb-0"
          >
            {index < stages.length - 1 ? (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute top-8 bottom-0 left-[15px] w-0.5',
                  progress === 'DONE' ? 'bg-baq-green-600' : 'bg-border-subtle',
                )}
              />
            ) : null}
            <span
              aria-hidden="true"
              className={cn(
                'relative flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                MARKS[progress],
              )}
            >
              {progress === 'DONE' ? <Check className="size-4" /> : index + 1}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-0.5">
              <h3 className="font-brand text-lg leading-snug font-semibold wrap-anywhere text-baq-blue-600">
                {stage.name}
              </h3>
              <p className={cn('text-sm', current ? 'font-semibold' : 'text-text-muted')}>
                {stageDateLabel(stages, index)}
              </p>
              {stage.message ? (
                <p
                  className={cn(
                    'leading-normal wrap-anywhere whitespace-pre-line text-text-secondary',
                    current && 'rounded-xl bg-baq-blue-50 p-3.5 text-text-primary',
                  )}
                >
                  {stage.message}
                </p>
              ) : null}
              {/* El enlace de una etapa que no ha empezado todavía no sirve. */}
              {stage.link && progress !== 'UPCOMING' ? (
                <a
                  href={stage.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({
                    variant: current ? 'accent' : 'outline',
                    size: 'lg',
                    className: 'w-full sm:w-fit',
                  })}
                >
                  <ExternalLink aria-hidden="true" />
                  Abrir enlace
                </a>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
