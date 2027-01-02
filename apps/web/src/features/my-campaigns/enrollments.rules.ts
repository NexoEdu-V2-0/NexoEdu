import { CampaignDocumentStatus, EnrollmentStatus, type MyEnrollment } from '@nexoedu/shared';

/** Ruta del detalle de una inscripción. La misma que llega en los avisos de la API. */
export function enrollmentPath({ origin, id }: Pick<MyEnrollment, 'origin' | 'id'>): string {
  return `/student/campaigns/enrollments/${origin}/${id}`;
}

/** `true` si el estudiante se inscribió, no completó sus datos y todavía puede hacerlo. */
export function hasPendingData(enrollment: MyEnrollment): boolean {
  return enrollment.enrollmentStatus === EnrollmentStatus.ENROLLED && enrollment.canUpdateData;
}

/** Lo que le falta con el documento de la institución, o `null` si hoy no tiene nada que hacer. */
export function pendingDocumentLabel({ document }: MyEnrollment): string | null {
  if (!document?.canSubmit) return null;
  return document.status === CampaignDocumentStatus.RETURNED
    ? `Te devolvieron "${document.name}". Mira el motivo y vuelve a subirlo.`
    : `Te falta subir "${document.name}".`;
}
