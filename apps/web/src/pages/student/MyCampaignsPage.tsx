import type { MyCampaignCard } from '@nexoedu/shared';
import { ClipboardList, Megaphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CampaignCard, CampaignCardGrid } from '@/components/ui/campaign-card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  CampaignCategoryBadge,
  CampaignOriginBadge,
} from '@/features/campaigns/components/CampaignBadges';
import { useEnroll, useMyCampaigns, useMyEnrollments } from '@/features/my-campaigns/api';
import { CampaignDataDialog } from '@/features/my-campaigns/components/CampaignDataDialog';
import { EnrollmentList } from '@/features/my-campaigns/components/EnrollmentList';
import { toastApiError } from '@/lib/api/errors';
import { formatBogotaDate } from '@/lib/dates';

const AVAILABLE_TAB = 'disponibles';
const ENROLLMENTS_TAB = 'inscripciones';

/** Mis campañas (`/student/campaigns`): inscribirse y ver en qué va cada inscripción. */
export function MyCampaignsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === ENROLLMENTS_TAB ? ENROLLMENTS_TAB : AVAILABLE_TAB;
  const campaigns = useMyCampaigns();
  const enrollments = useMyEnrollments();
  const enroll = useEnroll();
  const [editing, setEditing] = useState<{
    campaign: MyCampaignCard;
    justEnrolled?: boolean;
  } | null>(null);
  const error = campaigns.error ?? enrollments.error;
  // En las que ya se inscribió las sigue desde la otra pestaña.
  const available = campaigns.data?.filter((campaign) => !campaign.enrollmentStatus);

  useEffect(() => {
    if (error) toastApiError(error);
  }, [error]);

  function changeTab(value: string) {
    setSearchParams(value === ENROLLMENTS_TAB ? { tab: ENROLLMENTS_TAB } : {}, { replace: true });
  }

  async function enrollIn(campaign: MyCampaignCard) {
    try {
      // Queda inscrito de una vez; si cierra el formulario, lo completa después.
      setEditing({ campaign: await enroll.mutateAsync(campaign), justEnrolled: true });
    } catch (cause) {
      toastApiError(cause);
    }
  }

  function closeDialog() {
    // Recién inscrito, la campaña ya no está en Disponibles: lo llevamos a donde quedó.
    if (editing?.justEnrolled) changeTab(ENROLLMENTS_TAB);
    setEditing(null);
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Mis campañas"
        meta={
          <span>
            Inscríbete en las campañas de tu institución y de la Secretaría de Educación, y mira en
            qué va cada una.
          </span>
        }
      />
      <Tabs value={tab} onValueChange={(value) => changeTab(String(value))}>
        <TabsList aria-label="Mis campañas">
          <TabsTrigger value={AVAILABLE_TAB}>
            Disponibles{available ? ` (${available.length})` : ''}
          </TabsTrigger>
          <TabsTrigger value={ENROLLMENTS_TAB}>
            Mis inscripciones{enrollments.data ? ` (${enrollments.data.length})` : ''}
          </TabsTrigger>
        </TabsList>
        <TabsContent value={AVAILABLE_TAB}>
          {campaigns.isError ? (
            <LoadError onRetry={() => campaigns.refetch()} />
          ) : !available ? (
            <LoadingCards />
          ) : available.length === 0 ? (
            <EmptyState
              icon={<Megaphone aria-hidden="true" />}
              title="Por ahora no tienes campañas nuevas"
              description="Cuando tu institución o la Secretaría de Educación abran una campaña para ti, la verás aquí y te avisaremos con una notificación."
              action={
                enrollments.data?.length ? (
                  <Button variant="outline" size="lg" onClick={() => changeTab(ENROLLMENTS_TAB)}>
                    <ClipboardList aria-hidden="true" />
                    Ver mis inscripciones
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <CampaignCardGrid>
              {available.map((campaign) => (
                <li key={`${campaign.origin}-${campaign.id}`} className="min-w-0">
                  <AvailableCampaign
                    campaign={campaign}
                    enrolling={enroll.isPending}
                    onEnroll={() => enrollIn(campaign)}
                  />
                </li>
              ))}
            </CampaignCardGrid>
          )}
        </TabsContent>
        <TabsContent value={ENROLLMENTS_TAB}>
          {enrollments.isError ? (
            <LoadError onRetry={() => enrollments.refetch()} />
          ) : !enrollments.data ? (
            <LoadingCards />
          ) : (
            <EnrollmentList
              enrollments={enrollments.data}
              onEdit={(campaign) => setEditing({ campaign })}
            />
          )}
        </TabsContent>
      </Tabs>
      {editing ? <CampaignDataDialog {...editing} onClose={closeDialog} /> : null}
    </div>
  );
}

function LoadingCards() {
  return (
    <CampaignCardGrid aria-label="Cargando campañas">
      {[1, 2, 3].map((item) => (
        <li key={item}>
          <Skeleton className="h-96 w-full" />
        </li>
      ))}
    </CampaignCardGrid>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <EmptyState
      title="No pudimos cargar tus campañas"
      description="Revisa tu conexión e intenta de nuevo."
      action={
        <Button variant="outline" size="lg" onClick={onRetry}>
          Reintentar
        </Button>
      }
    />
  );
}

function AvailableCampaign({
  campaign,
  enrolling,
  onEnroll,
}: {
  campaign: MyCampaignCard;
  enrolling: boolean;
  onEnroll: () => void;
}) {
  return (
    <CampaignCard
      title={campaign.title}
      description={campaign.description}
      imageUrl={campaign.imageUrl}
      dates={campaign.endsAt ? `Hasta ${formatBogotaDate(campaign.endsAt)}` : 'Sin fecha de cierre'}
      badges={
        <>
          <CampaignOriginBadge origin={campaign.origin} />
          <CampaignCategoryBadge category={campaign.category} />
          <Badge variant="blue">Nueva</Badge>
        </>
      }
    >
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
    </CampaignCard>
  );
}
