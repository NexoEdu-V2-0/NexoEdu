import { currentStageIndex, type CampaignStage } from '@nexoedu/shared';
import { cn } from '@/lib/utils';
import { stageProgress, type StageProgress } from '../stages.rules';

const SEGMENTS: Record<StageProgress, string> = {
  DONE: 'bg-baq-green-600',
  CURRENT: 'bg-baq-blue-600',
  UPCOMING: 'bg-baq-blue-100',
};

/** Resumen de en qué etapa va la campaña: una barra por etapa y el nombre de la actual. */
export function StageBar({ stages }: { stages: CampaignStage[] }) {
  const current = currentStageIndex(stages);
  return (
    <div className="flex flex-col gap-2">
      {/* Es adorno: el texto de abajo dice lo mismo. */}
      <div className="flex gap-1.5" aria-hidden="true">
        {stages.map((stage, index) => (
          <span
            key={index}
            className={cn('h-2 flex-1 rounded-full', SEGMENTS[stageProgress(stages, index)])}
          />
        ))}
      </div>
      <p className="wrap-anywhere">
        <strong className="font-semibold">
          Etapa {current + 1} de {stages.length}:
        </strong>{' '}
        {stages[current]?.name}
      </p>
    </div>
  );
}
