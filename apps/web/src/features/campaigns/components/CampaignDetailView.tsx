import {
  CampaignStatus,
  MAX_OPEN_CAMPAIGNS_PER_SCHOOL,
  type CampaignDetail,
  type CampaignOrigin,
} from '@nexoedu/shared';
import { CalendarDays, CircleStop, Megaphone, Pencil, RotateCcw, Send, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, buttonVariants } from '@/components/ui/button';
import { DismissibleCallout } from '@/components/ui/dismissible-callout';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useCatalogs } from '@/features/catalogs/api';
import { HideInSupport } from '@/features/support/components/HideInSupport';
import { useBreadcrumbEntity } from '@/layouts/AppLayout';
import { isMissingRecord, toastApiError } from '@/lib/api/errors';
import { useCampaign, useCampaignFollowUp } from '../api';
import { campaignDates, campaignsPath } from '../campaigns.rules';
import {
  CampaignCategoryBadge,
  CampaignOriginBadge,
  CampaignStatusBadge,
  SystemCampaignBadge,
} from './CampaignBadges';
import { DiscardDraftDialog } from './DiscardDraftDialog';
import { DocumentPanel } from './DocumentPanel';
import { ExtendCampaignDialog } from './ExtendCampaignDialog';
import { FinishCampaignDialog } from './FinishCampaignDialog';
import { FollowUpSection } from './FollowUpSection';
import { INITIAL_FOLLOW_UP } from '../follow-up.rules';
import { ReminderDialog } from './ReminderDialog';
import { StagesPanel } from './StagesPanel';

/** Detalle y seguimiento de una campaña, igual para el admin y el superadmin. */
export function CampaignDetailView({ origin, id }: { origin: CampaignOrigin; id: string }) {
  const campaign = useCampaign(origin, id);
  const back = { to: campaignsPath(origin), label: 'Campañas' };
  useBreadcrumbEntity(campaign.data?.title);

  // Si no existe basta con la pantalla: el toast repetiría lo mismo.
  const missing = isMissingRecord(campaign.error);
  useEffect(() => {
    if (campaign.error && !missing) toastApiError(campaign.error);
  }, [campaign.error, missing]);

  if (campaign.isPending) {
    return (
      <div className="flex flex-col gap-5" aria-label="Cargando campaña">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (campaign.isError) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader title="Campaña" back={back} />
        <EmptyState
          icon={<Megaphone />}
          title={missing ? 'No encontramos esta campaña' : 'No pudimos cargar la campaña'}
          description={
            missing ? 'Puede que el enlace esté mal.' : 'Revisa tu conexión e intenta de nuevo.'
          }
          action={
            missing ? undefined : (
              <Button variant="outline" size="lg" onClick={() => campaign.refetch()}>
                Reintentar
              </Button>
            )
          }
        />
      </div>
    );
  }

  return <CampaignDetailContent campaign={campaign.data} back={back} />;
}

function CampaignDetailContent({
  campaign,
  back,
}: {
  campaign: CampaignDetail;
  back: { to: string; label: string };
}) {
  const catalogs = useCatalogs();
  const [extendOpen, setExtendOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const closed = campaign.status === CampaignStatus.CLOSED;
  // Un borrador no está corriendo, y Graduados no se cierra.
  const canFinish = !campaign.isSystemCampaign && campaign.status === CampaignStatus.ACTIVE;
  const canExtend = !campaign.isSystemCampaign && campaign.status !== CampaignStatus.DRAFT;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={campaign.title}
        back={back}
        meta={
          <>
            {campaign.isSystemCampaign ? (
              <SystemCampaignBadge />
            ) : (
              <CampaignOriginBadge origin={campaign.origin} />
            )}
            <CampaignStatusBadge campaign={campaign} />
            <CampaignCategoryBadge category={campaign.category} />
            <span className="inline-flex items-center gap-1.5 text-sm">
              <CalendarDays className="size-4" aria-hidden="true" />
              {campaignDates(campaign.startsAt, campaign.endsAt)}
            </span>
          </>
        }
        actions={
          <HideInSupport>
            {campaign.isSystemCampaign ? <ReminderButton campaign={campaign} /> : null}
            {campaign.canDiscard ? (
              <Button variant="outline" size="lg" onClick={() => setDiscardOpen(true)}>
                <Trash2 aria-hidden="true" />
                Descartar borrador
              </Button>
            ) : null}
            {canFinish ? (
              <Button variant="outline" size="lg" onClick={() => setFinishOpen(true)}>
                <CircleStop aria-hidden="true" />
                Finalizar campaña
              </Button>
            ) : null}
            {canExtend ? (
              <Button variant="outline" size="lg" onClick={() => setExtendOpen(true)}>
                <RotateCcw aria-hidden="true" />
                Reabrir o extender
              </Button>
            ) : null}
            <Link
              to={`${campaignsPath(campaign.origin)}/${campaign.id}/edit`}
              // En Graduados la acción principal es el recordatorio.
              className={buttonVariants({
                variant: campaign.isSystemCampaign ? 'outline' : 'default',
                size: 'lg',
              })}
            >
              <Pencil aria-hidden="true" />
              {campaign.isSystemCampaign ? 'Editar texto' : 'Editar'}
            </Link>
          </HideInSupport>
        }
      />

      {closed ? (
        <DismissibleCallout id="closed-campaign" tone="info">
          Está <strong>cerrada</strong>. Al reabrirla vuelve a estar activa
          {campaign.origin === 'INSTITUTIONAL'
            ? ` y cuenta otra vez para el tope de ${MAX_OPEN_CAMPAIGNS_PER_SCHOOL} campañas abiertas`
            : ''}
          .
        </DismissibleCallout>
      ) : null}

      {campaign.isSystemCampaign ? (
        <DismissibleCallout id="graduates-campaign" tone="info" title="Campaña del sistema.">
          Solo se pueden editar el título, la descripción y el mensaje del correo. No se reabre ni
          se extiende. El recordatorio se puede enviar una vez cada 24 horas.
        </DismissibleCallout>
      ) : null}

      {campaign.stages.length > 0 ? <StagesPanel campaign={campaign} /> : null}
      {campaign.document ? (
        <DocumentPanel
          campaign={campaign}
          document={campaign.document}
          grades={catalogs.data?.grades}
        />
      ) : null}

      <FollowUpSection campaign={campaign} catalogs={catalogs.data} />

      <DiscardDraftDialog campaign={campaign} open={discardOpen} onOpenChange={setDiscardOpen} />
      <FinishCampaignDialog campaign={campaign} open={finishOpen} onOpenChange={setFinishOpen} />
      <ExtendCampaignDialog campaign={campaign} open={extendOpen} onOpenChange={setExtendOpen} />
    </div>
  );
}

/** Botón del recordatorio de Graduados. Se apaga si ya nadie falta. */
function ReminderButton({ campaign }: { campaign: CampaignDetail }) {
  const [open, setOpen] = useState(false);
  const { data } = useCampaignFollowUp(campaign.origin, campaign.id, INITIAL_FOLLOW_UP);
  return (
    <>
      <Button variant="accent" size="lg" disabled={!data?.missing} onClick={() => setOpen(true)}>
        <Send aria-hidden="true" />
        Enviar recordatorio
      </Button>
      {data ? (
        <ReminderDialog campaign={campaign} followUp={data} open={open} onOpenChange={setOpen} />
      ) : null}
    </>
  );
}
