import { EnrollmentStatus, type MyEnrollment } from '@nexoedu/shared';

/** Ruta del detalle de una inscripción. La misma que llega en los avisos de la API. */
export function enrollmentPath({ origin, id }: Pick<MyEnrollment, 'origin' | 'id'>): string {
  return `/student/campaigns/enrollments/${origin}/${id}`;
}

/** `true` si el estudiante se inscribió, no completó sus datos y todavía puede hacerlo. */
export function hasPendingData(enrollment: MyEnrollment): boolean {
  return enrollment.enrollmentStatus === EnrollmentStatus.ENROLLED && enrollment.canUpdateData;
}
