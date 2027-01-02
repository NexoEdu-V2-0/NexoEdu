import { ConflictException } from '@nestjs/common';
import {
  CAMPAIGN_DOCUMENT_RETENTION_DAYS,
  CampaignDocumentStatus,
  CampaignStatus,
  ErrorCode,
  type CampaignDocument,
  type CampaignDocumentInput,
  type CampaignDocumentSubmission,
  type MyCampaignDocument,
} from '@nexoedu/shared';
import { bogotaToday } from './eligibility.rules';

const DAY_MS = 86_400_000;

/**
 * Documento como se guarda en la columna `document`. Es un `type` y no una
 * interfaz porque Prisma solo acepta así un objeto dentro de una columna JSON.
 */
export type StoredDocument = {
  name: string;
  instructions: string;
  mustReturn: boolean;
  dueDate: string | null;
  /** Clave del PDF en el almacenamiento. Nunca sale en la respuesta. */
  fileKey: string;
};

/** Lo que devolvió un estudiante, como está en la base. */
export interface SubmissionRow {
  campaignId: string;
  fileKey: string | null;
  status: CampaignDocumentStatus;
  returnReason: string | null;
  submittedAt: Date;
  reviewedAt: Date | null;
}

/** Lo que se necesita de la campaña para saber los plazos del documento. */
export interface DocumentCampaign {
  document: unknown;
  status: CampaignStatus;
  endsAt: Date | null;
}

/** 409 con el motivo, para todo lo que el documento no admite en su estado actual. */
export function documentConflict(message: string): never {
  throw new ConflictException({ code: ErrorCode.CAMPAIGN_DOCUMENT_CONFLICT, message });
}

/** La columna solo la escribe CampaignDocumentsService, así que basta con decir qué trae. */
export function storedDocument(document: unknown): StoredDocument | null {
  return (document as StoredDocument | null | undefined) ?? null;
}

/** Documento para la respuesta: sin la clave del archivo. */
export function toCampaignDocument(document: unknown): CampaignDocument | null {
  const stored = storedDocument(document);
  if (!stored) return null;
  const { name, instructions, mustReturn, dueDate } = stored;
  return { name, instructions, mustReturn, dueDate };
}

/**
 * Arma el documento que se va a guardar.
 * @param before El que tenía la campaña, si tenía.
 * @param newKey Clave del PDF nuevo; sin ella se conserva el anterior.
 * @param inUse `true` si algún estudiante ya lo devolvió: cambiar el archivo o dejar
 *   de pedirlo haría que lo ya firmado no corresponda con lo que se pidió.
 * @throws ConflictException 409 `CAMPAIGN_DOCUMENT_CONFLICT`.
 */
export function nextDocument(
  input: CampaignDocumentInput,
  before: StoredDocument | null,
  newKey: string | null,
  inUse: boolean,
): StoredDocument {
  if (inUse && (newKey || input.mustReturn !== before?.mustReturn)) {
    documentConflict(
      'Ya hay estudiantes que devolvieron este documento: solo puedes cambiar el nombre, las instrucciones y la fecha.',
    );
  }
  const fileKey = newKey ?? before?.fileKey;
  if (!fileKey) throw new Error('Un documento nuevo necesita su archivo');
  return {
    name: input.name,
    instructions: input.instructions,
    mustReturn: input.mustReturn,
    // Si no hay que devolverlo, una fecha límite no significa nada.
    dueDate: input.mustReturn ? input.dueDate : null,
    fileKey,
  };
}

/**
 * Dice si el estudiante puede subir el documento hoy. Sin revisar o aprobado no se
 * cambia: así la institución nunca aprueba un archivo distinto del que vio.
 */
export function canSubmitDocument(
  campaign: DocumentCampaign,
  submission: Pick<SubmissionRow, 'status'> | null,
  now: Date,
): boolean {
  const document = storedDocument(campaign.document);
  if (!document?.mustReturn) return false;
  // Si se lo devolvieron, la institución lo está esperando aunque haya pasado la fecha.
  if (submission) return submission.status === CampaignDocumentStatus.RETURNED;
  if (document.dueDate) return bogotaToday(now) <= document.dueDate;
  return campaign.status !== CampaignStatus.CLOSED && (!campaign.endsAt || campaign.endsAt >= now);
}

/** Documento de la campaña como lo ve el estudiante, o `null` si no hay. */
export function toMyCampaignDocument(
  campaign: DocumentCampaign,
  submission: SubmissionRow | null,
  now: Date,
): MyCampaignDocument | null {
  const document = toCampaignDocument(campaign.document);
  if (!document) return null;
  return {
    ...document,
    status: submission?.status ?? null,
    returnReason: submission?.returnReason ?? null,
    submittedAt: submission?.submittedAt.toISOString() ?? null,
    canSubmit: canSubmitDocument(campaign, submission, now),
    hasFile: Boolean(submission?.fileKey),
  };
}

/** Extensión del archivo según su clave. */
export function documentExtension(fileKey: string): 'pdf' | 'webp' {
  return fileKey.endsWith('.pdf') ? 'pdf' : 'webp';
}

/** Estudiante inscrito con lo que devolvió (como mucho una fila). */
export interface SubmissionStudentRow {
  id: string;
  firstNames: string;
  lastNames: string;
  gradeCode: string;
  groupName: string | null;
  campaignDocuments: Omit<SubmissionRow, 'campaignId'>[];
}

/** Fila de la revisión. Sin datos de contacto: aquí no hacen falta. */
export function toSubmissionItem(student: SubmissionStudentRow): CampaignDocumentSubmission {
  const submission = student.campaignDocuments[0];
  const fileKey = submission?.fileKey;
  return {
    studentId: student.id,
    firstNames: student.firstNames,
    lastNames: student.lastNames,
    gradeCode: student.gradeCode,
    groupName: student.groupName,
    status: submission?.status ?? null,
    returnReason: submission?.returnReason ?? null,
    submittedAt: submission?.submittedAt.toISOString() ?? null,
    reviewedAt: submission?.reviewedAt?.toISOString() ?? null,
    fileKind: fileKey ? (documentExtension(fileKey) === 'pdf' ? 'PDF' : 'IMAGE') : null,
  };
}

/**
 * Dice si ya toca borrar lo que subieron los estudiantes (ADR 0019): 90 días
 * después del cierre o de la fecha límite del documento, lo que pase de último.
 */
export function isPurgeable(
  campaign: Pick<DocumentCampaign, 'document' | 'endsAt'>,
  now: Date,
): boolean {
  if (!campaign.endsAt) return false;
  const { dueDate } = storedDocument(campaign.document) ?? { dueDate: null };
  const due = dueDate ? new Date(`${dueDate}T23:59:59-05:00`).getTime() : 0;
  const end = Math.max(campaign.endsAt.getTime(), due);
  return end + CAMPAIGN_DOCUMENT_RETENTION_DAYS * DAY_MS <= now.getTime();
}
