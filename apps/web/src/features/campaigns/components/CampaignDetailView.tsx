import {
  CampaignStatus,
  MAX_OPEN_CAMPAIGNS_PER_SCHOOL,
  type CampaignDetail,
  type CampaignOrigin,
} from '@nexoedu/shared';
import { CalendarDays, Megaphone, Pencil, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, buttonVariants } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useCatalogs } from '@/features/catalogs/api';
import { useBreadcrumbEntity } from '@/layouts/AppLayout';
import { ApiError } from '@/lib/api/client';
import { toastApiError } from '@/lib/api/errors';
import { useCampaign } from '../api';
import { campaignDates, campaignsPath } from '../campaigns.rules';
import { CampaignOriginBadge, CampaignStatusBadge, SystemCampaignBadge } from './CampaignBadges';
import { ExtendCampaignDialog } from './ExtendCampaignDialog';
import { FollowUpSection } from './FollowUpSection';

/** Detalle y seguimiento de una campaña, igual para el admin y el superadmin. */
export function CampaignDetailView({ origin, id }: { origin: CampaignOrigin; id: string }) {
  const campaign = useCampaign(origin, id);
  const back = { to: campaignsPath(origin), label: 'Campañas' };
  useBreadcrumbEntity(campaign.data?.title);

  useEffect(() => {
    if (campaign.error) toastApiError(campaign.error);
  }, [campaign.error]);

  if (campaign.isPending) {
    return (
      <div className="flex flex-col gap-5" aria-label="Cargando campaña">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (campaign.isError) {
    const missing = campaign.error instanceof ApiError && campaign.error.status === 404;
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
  const closed = campaign.status === CampaignStatus.CLOSED;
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
            <span className="inline-flex items-center gap-1.5 text-sm">
              <CalendarDays className="size-4" aria-hidden="true" />
              {campaignDates(campaign.startsAt, campaign.endsAt)}
            </span>
          </>
        }
        actions={
          <>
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
          </>
        }
      />

      {closed ? (
        <Callout tone="info">
          Está <strong>cerrada</strong>. Al reabrirla vuelve a estar activa
          {campaign.origin === 'INSTITUTIONAL'
            ? ` y cuenta otra vez para el tope de ${MAX_OPEN_CAMPAIGNS_PER_SCHOOL} campañas abiertas`
            : ''}
          .
        </Callout>
      ) : null}

      <FollowUpSection campaign={campaign} catalogs={catalogs.data} />

      <ExtendCampaignDialog campaign={campaign} open={extendOpen} onOpenChange={setExtendOpen} />
    </div>
  );
}
