import { CampaignStatus, currentStageIndex, type CampaignDetail } from '@nexoedu/shared';
import { Pencil, Send } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/section-card';
import { HideInSupport } from '@/features/support/components/HideInSupport';
import { hasStarted } from '../campaign-form.rules';
import { StageDialog } from './StageDialog';
import { StageTimeline } from './StageTimeline';

/** Etapas de la campaña con sus acciones, para quien la lanzó. */
export function StagesPanel({ campaign }: { campaign: CampaignDetail }) {
  const [dialog, setDialog] = useState<'advance' | 'edit' | null>(null);
  const { stages } = campaign;
  const current = currentStageIndex(stages);
  const running = campaign.status !== CampaignStatus.DRAFT && hasStarted(campaign, new Date());

  return (
    <SectionCard
      title="Etapas"
      description={
        campaign.origin === 'DISTRICT'
          ? 'Lo que escribas aquí lo ven los inscritos y sus instituciones.'
          : 'Lo que escribas aquí lo ven los inscritos.'
      }
    >
      <StageTimeline stages={stages} />
      {running ? (
        <HideInSupport>
          <div className="flex flex-wrap gap-2 *:w-full sm:*:w-auto">
            {current < stages.length - 1 ? (
              <Button variant="accent" size="lg" onClick={() => setDialog('advance')}>
                <Send aria-hidden="true" />
                Pasar a la etapa {current + 2}
              </Button>
            ) : null}
            <Button variant="outline" size="lg" onClick={() => setDialog('edit')}>
              <Pencil aria-hidden="true" />
              Cambiar el mensaje actual
            </Button>
          </div>
        </HideInSupport>
      ) : (
        <p className="text-sm text-text-muted">
          Podrás pasar de etapa cuando la campaña esté publicada y empiece.
        </p>
      )}
      {dialog ? (
        <StageDialog campaign={campaign} mode={dialog} onClose={() => setDialog(null)} />
      ) : null}
    </SectionCard>
  );
}
