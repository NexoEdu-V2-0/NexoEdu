import type { CampaignDetail } from '@nexoedu/shared';
import { GraduationCap, Send, Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ProgressBar } from '@/components/ui/progress-bar';
import { Skeleton } from '@/components/ui/skeleton';
import { HideInSupport } from '@/features/support/components/HideInSupport';
import { useCampaignFollowUp } from '../api';
import { campaignsPath, formatCount } from '../campaigns.rules';
import { INITIAL_FOLLOW_UP, percentLabel } from '../follow-up.rules';
import { CampaignStatusBadge, SystemCampaignBadge } from './CampaignBadges';
import { ReminderDialog } from './ReminderDialog';

/** Graduados, fija arriba de la lista del colegio, con su avance y el recordatorio. */
export function GraduatesCard({ campaign }: { campaign: CampaignDetail }) {
  const [reminderOpen, setReminderOpen] = useState(false);
  // Es la misma consulta con la que abre el detalle, así que allá llega de la caché.
  const followUp = useCampaignFollowUp(campaign.origin, campaign.id, INITIAL_FOLLOW_UP);
  const { data } = followUp;

  return (
    <Card className="flex-row flex-wrap gap-x-7 gap-y-4 border-baq-green-200 bg-baq-green-50 p-5 text-[15px]">
      <div className="flex min-w-0 flex-[1_1_300px] gap-3.5">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-baq-green-600 text-white">
          <GraduationCap className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap gap-1.5">
            <SystemCampaignBadge />
            <CampaignStatusBadge campaign={campaign} />
          </div>
          <h2 className="mt-1.5 font-brand text-xl font-semibold wrap-anywhere text-baq-blue-600">
            {campaign.title}
          </h2>
          <p className="mt-1 leading-normal text-text-secondary">
            Nace con cada institución y no tiene fecha de cierre. Solo la ven los estudiantes de
            grado 11 marcados «por graduarse».
          </p>
        </div>
      </div>
      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-2">
        {data ? (
          <>
            <div className="flex justify-between gap-3 text-sm">
              <span className="text-text-secondary">
                {formatCount(data.updated)} de {formatCount(data.eligible)} actualizaron sus datos
              </span>
              <strong>{percentLabel(data.percentUpdated / 100)}</strong>
            </div>
            <ProgressBar value={data.percentUpdated} label={`Avance de ${campaign.title}`} />
          </>
        ) : followUp.isError ? (
          <p className="text-sm text-text-secondary">No pudimos cargar el avance.</p>
        ) : (
          <Skeleton className="h-10 w-full" />
        )}
        <div className="mt-1.5 flex flex-wrap gap-2">
          <HideInSupport>
            <Button
              variant="accent"
              size="lg"
              disabled={!data?.missing}
              onClick={() => setReminderOpen(true)}
            >
              <Send aria-hidden="true" />
              Enviar recordatorio
            </Button>
          </HideInSupport>
          <Link
            to={`${campaignsPath(campaign.origin)}/${campaign.id}`}
            className={buttonVariants({ variant: 'outline', size: 'lg' })}
          >
            <Users aria-hidden="true" />
            Ver seguimiento
          </Link>
        </div>
      </div>
      {data ? (
        <ReminderDialog
          campaign={campaign}
          followUp={data}
          open={reminderOpen}
          onOpenChange={setReminderOpen}
        />
      ) : null}
    </Card>
  );
}
