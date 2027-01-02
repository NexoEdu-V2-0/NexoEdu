import type { MyEnrollment } from '@nexoedu/shared';
import { ClipboardList, Pencil } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import {
  CampaignCategoryBadge,
  CampaignOriginBadge,
} from '@/features/campaigns/components/CampaignBadges';
import { StageBar } from '@/features/campaigns/components/StageBar';
import { enrollmentPath, hasPendingData, pendingDocumentLabel } from '../enrollments.rules';
import { EnrollmentState } from './EnrollmentState';

/** "Mis inscripciones": en qué va cada campaña, también las que ya cerraron. */
export function EnrollmentList({
  enrollments,
  onEdit,
}: {
  enrollments: MyEnrollment[];
  onEdit: (enrollment: MyEnrollment) => void;
}) {
  if (enrollments.length === 0) {
    return (
      <EmptyState
        icon={<ClipboardList aria-hidden="true" />}
        title="Todavía no te has inscrito"
        description="Cuando te inscribas en una campaña, aquí verás en qué va."
      />
    );
  }
  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {enrollments.map((enrollment) => (
        <li key={`${enrollment.origin}-${enrollment.id}`} className="min-w-0">
          <EnrollmentCard enrollment={enrollment} onEdit={() => onEdit(enrollment)} />
        </li>
      ))}
    </ul>
  );
}

function EnrollmentCard({ enrollment, onEdit }: { enrollment: MyEnrollment; onEdit: () => void }) {
  const pending = hasPendingData(enrollment);
  const pendingDocument = pendingDocumentLabel(enrollment);
  const action = pendingDocument
    ? 'Ver documento'
    : enrollment.stages.length > 0
      ? 'Ver en qué va'
      : 'Ver detalle';
  return (
    <Card className="h-full gap-3 p-5 text-[15px]">
      <div className="flex flex-wrap gap-1.5">
        <CampaignOriginBadge origin={enrollment.origin} />
        <CampaignCategoryBadge category={enrollment.category} />
        {pending || pendingDocument ? <Badge variant="yellow">Te falta un paso</Badge> : null}
      </div>
      <h3 className="font-brand text-lg leading-snug font-semibold wrap-anywhere text-baq-blue-600">
        {enrollment.title}
      </h3>
      {enrollment.stages.length > 0 ? <StageBar stages={enrollment.stages} /> : null}
      <EnrollmentState enrollment={enrollment} />
      {pendingDocument ? (
        <p className="wrap-anywhere text-text-secondary">{pendingDocument}</p>
      ) : null}
      <div className="mt-auto flex flex-col gap-2 pt-1">
        {pending ? (
          <Button
            variant="accent"
            size="lg"
            aria-label={`Completar mis datos en ${enrollment.title}`}
            onClick={onEdit}
          >
            <Pencil aria-hidden="true" />
            Completar mis datos
          </Button>
        ) : null}
        <Link
          to={enrollmentPath(enrollment)}
          aria-label={`${action} ${enrollment.title}`}
          className={buttonVariants({
            variant:
              pending || (enrollment.stages.length === 0 && !pendingDocument)
                ? 'outline'
                : 'accent',
            size: 'lg',
          })}
        >
          {action}
        </Link>
      </div>
    </Card>
  );
}
