import type { MyEnrollment } from '@nexoedu/shared';
import { ClipboardList, Pencil } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  CampaignCategoryBadge,
  CampaignOriginBadge,
} from '@/features/campaigns/components/CampaignBadges';
import { StageTimeline } from '@/features/campaigns/components/StageTimeline';
import { useMyEnrollments } from '@/features/my-campaigns/api';
import { CampaignDataDialog } from '@/features/my-campaigns/components/CampaignDataDialog';
import { DocumentCard } from '@/features/my-campaigns/components/DocumentCard';
import { EnrollmentState } from '@/features/my-campaigns/components/EnrollmentState';
import { hasPendingData } from '@/features/my-campaigns/enrollments.rules';
import { useBreadcrumbEntity } from '@/layouts/AppLayout';
import { toastApiError } from '@/lib/api/errors';

const BACK = { to: '/student/campaigns?tab=inscripciones', label: 'Mis inscripciones' };

/** En qué va una inscripción (`/student/campaigns/enrollments/:origin/:id`). */
export function MyEnrollmentPage() {
  const { origin, id } = useParams();
  // Son pocas y la lista ya trae todo, así que no hace falta otra petición.
  const enrollments = useMyEnrollments();
  const enrollment = enrollments.data?.find((item) => item.origin === origin && item.id === id);
  useBreadcrumbEntity(enrollment?.title);

  useEffect(() => {
    if (enrollments.error) toastApiError(enrollments.error);
  }, [enrollments.error]);

  if (enrollment) return <EnrollmentDetail enrollment={enrollment} />;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Mi inscripción" back={BACK} />
      {enrollments.isPending ? (
        <div aria-label="Cargando tu inscripción">
          <Skeleton className="h-64 w-full" />
        </div>
      ) : enrollments.isError ? (
        <EmptyState
          title="No pudimos cargar tu inscripción"
          description="Revisa tu conexión e intenta de nuevo."
          action={
            <Button variant="outline" size="lg" onClick={() => enrollments.refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={<ClipboardList aria-hidden="true" />}
          title="No encontramos esta inscripción"
          description="Puede que el enlace esté mal."
        />
      )}
    </div>
  );
}

function EnrollmentDetail({ enrollment }: { enrollment: MyEnrollment }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={enrollment.title}
        back={BACK}
        meta={
          <>
            <CampaignOriginBadge origin={enrollment.origin} />
            <CampaignCategoryBadge category={enrollment.category} />
          </>
        }
      />
      <SectionCard title="Tu inscripción">
        <EnrollmentState enrollment={enrollment} />
        {hasPendingData(enrollment) ? (
          <Button variant="accent" size="lg" className="sm:w-fit" onClick={() => setEditing(true)}>
            <Pencil aria-hidden="true" />
            Completar mis datos
          </Button>
        ) : null}
      </SectionCard>
      {enrollment.document ? (
        <DocumentCard enrollment={enrollment} document={enrollment.document} />
      ) : null}
      {enrollment.stages.length > 0 ? (
        <>
          <SectionCard title="Etapas de la campaña">
            <StageTimeline stages={enrollment.stages} />
          </SectionCard>
          <Callout tone="info">
            Estas etapas son iguales para todos los inscritos: cuentan en qué va la campaña, no el
            resultado de cada persona.
          </Callout>
        </>
      ) : null}
      <SectionCard title="Sobre la campaña">
        <p className="leading-normal wrap-anywhere whitespace-pre-line text-text-secondary">
          {enrollment.description}
        </p>
      </SectionCard>
      {editing ? (
        <CampaignDataDialog campaign={enrollment} onClose={() => setEditing(false)} />
      ) : null}
    </div>
  );
}
