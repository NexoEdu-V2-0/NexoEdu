import { EnrollmentStatus, type MyCampaignCard } from '@nexoedu/shared';
import { Check, Pencil, Megaphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CampaignCard, CampaignCardGrid } from '@/components/ui/campaign-card';
import { DataTablePagination } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { CampaignOriginBadge } from '@/features/campaigns/components/CampaignBadges';
import { useEnroll, useMyCampaigns } from '@/features/my-campaigns/api';
import { CampaignDataDialog } from '@/features/my-campaigns/components/CampaignDataDialog';
import { parseMyCampaignsParams } from '@/features/my-campaigns/my-campaigns.rules';
import { totalPages, updateListPage, updateListPageSize } from '@/features/tenants/tenants.rules';
import { toastApiError } from '@/lib/api/errors';
import { formatBogotaDate } from '@/lib/dates';

const ENROLLMENT_VIEW = {
  NEW: { label: 'Nueva', badge: 'blue' },
  ENROLLED: { label: 'Inscrito', badge: 'yellow' },
  UPDATED: { label: 'Actualizado', badge: 'green' },
} as const;

/** Mis campañas (`/student/campaigns`): inscribirse y actualizar los datos que piden. */
export function MyCampaignsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const params = parseMyCampaignsParams(searchParams);
  const campaigns = useMyCampaigns(params);
  const enroll = useEnroll();
  const [editing, setEditing] = useState<MyCampaignCard | null>(null);

  useEffect(() => {
    if (campaigns.error) toastApiError(campaigns.error);
  }, [campaigns.error]);

  async function enrollIn(campaign: MyCampaignCard) {
    try {
      // Queda inscrito de una vez; si cierra el formulario, lo completa después.
      setEditing(await enroll.mutateAsync(campaign));
    } catch (error) {
      toastApiError(error);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Mis campañas"
        meta={
          <span>
            Campañas de tu colegio y de la Secretaría de Educación para las que cumples los
            requisitos. Confirma o corrige tus datos en cada una.
          </span>
        }
      />
      {campaigns.isPending ? (
        <CampaignCardGrid aria-label="Cargando campañas">
          {[1, 2, 3].map((item) => (
            <li key={item}>
              <Skeleton className="h-96 w-full" />
            </li>
          ))}
        </CampaignCardGrid>
      ) : campaigns.isError ? (
        <EmptyState
          title="No pudimos cargar tus campañas"
          description="Revisa tu conexión e intenta de nuevo."
          action={
            <Button variant="outline" size="lg" onClick={() => campaigns.refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : campaigns.data.total === 0 ? (
        <EmptyState
          icon={<Megaphone aria-hidden="true" />}
          title="Por ahora no tienes campañas"
          description="Cuando tu colegio o la Secretaría de Educación abran una campaña para ti, la verás aquí y te avisaremos con una notificación."
        />
      ) : (
        <>
          <CampaignCardGrid>
            {campaigns.data.items.map((campaign) => (
              <li key={`${campaign.origin}-${campaign.id}`} className="min-w-0">
                <MyCampaignItem
                  campaign={campaign}
                  enrolling={enroll.isPending}
                  onEnroll={() => enrollIn(campaign)}
                  onEdit={() => setEditing(campaign)}
                />
              </li>
            ))}
          </CampaignCardGrid>
          <DataTablePagination
            page={params.page}
            totalPages={totalPages(campaigns.data.total, params.pageSize)}
            total={campaigns.data.total}
            pageSize={params.pageSize}
            onPageChange={(page) => setSearchParams((current) => updateListPage(current, page))}
            onPageSizeChange={(pageSize) =>
              setSearchParams((current) => updateListPageSize(current, pageSize))
            }
          />
        </>
      )}
      {editing ? <CampaignDataDialog campaign={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function MyCampaignItem({
  campaign,
  enrolling,
  onEnroll,
  onEdit,
}: {
  campaign: MyCampaignCard;
  enrolling: boolean;
  onEnroll: () => void;
  onEdit: () => void;
}) {
  const view = ENROLLMENT_VIEW[campaign.enrollmentStatus ?? 'NEW'];
  return (
    <CampaignCard
      title={campaign.title}
      description={campaign.description}
      imageUrl={campaign.imageUrl}
      dates={campaign.endsAt ? `Hasta ${formatBogotaDate(campaign.endsAt)}` : 'Sin fecha de cierre'}
      badges={
        <>
          <CampaignOriginBadge origin={campaign.origin} />
          <Badge variant={view.badge}>{view.label}</Badge>
        </>
      }
    >
      {campaign.enrollmentStatus === EnrollmentStatus.UPDATED ? (
        <p className="flex min-h-11 items-center gap-2 font-semibold text-baq-green-700">
          <Check className="size-4 shrink-0" aria-hidden="true" />
          Actualizaste tus datos
        </p>
      ) : campaign.enrollmentStatus === EnrollmentStatus.ENROLLED ? (
        <Button
          variant="accent"
          size="lg"
          className="w-full"
          aria-label={`Completar mis datos en ${campaign.title}`}
          onClick={onEdit}
        >
          <Pencil aria-hidden="true" />
          Completar mis datos
        </Button>
      ) : (
        <Button
          variant="accent"
          size="lg"
          className="w-full"
          aria-label={`Inscribirme en ${campaign.title}`}
          disabled={enrolling}
          onClick={onEnroll}
        >
          Inscribirme
        </Button>
      )}
    </CampaignCard>
  );
}
