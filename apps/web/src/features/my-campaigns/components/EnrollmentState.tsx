import { EnrollmentStatus, type MyEnrollment } from '@nexoedu/shared';
import { Check } from 'lucide-react';
import { formatBogotaDate } from '@/lib/dates';
import { hasPendingData } from '../enrollments.rules';

/** En palabras, cómo quedó la inscripción del estudiante: completa, pendiente o sin completar. */
export function EnrollmentState({ enrollment }: { enrollment: MyEnrollment }) {
  if (enrollment.enrollmentStatus === EnrollmentStatus.UPDATED) {
    return (
      <div className="flex flex-col gap-1">
        <p className="flex items-center gap-2 font-semibold text-baq-green-700">
          <Check className="size-4 shrink-0" aria-hidden="true" />
          Inscrito, con tus datos al día
        </p>
        <p className="text-text-secondary">
          Actualizaste tus datos el {formatBogotaDate(enrollment.enrollmentUpdatedAt)}.
        </p>
      </div>
    );
  }
  return (
    <p className="text-text-secondary">
      {hasPendingData(enrollment)
        ? `Te falta completar tus datos${
            enrollment.endsAt ? ` antes del cierre, el ${formatBogotaDate(enrollment.endsAt)}` : ''
          }.`
        : 'Te inscribiste, pero la campaña cerró antes de que completaras tus datos.'}
    </p>
  );
}
