import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  AuditAction,
  CampaignDocumentStatus,
  CampaignOrigin,
  ErrorCode,
  NotificationType,
  type CampaignDetail,
  type CampaignDocumentInput,
  type CampaignDocumentQuery,
  type CampaignDocumentReview,
  type ReviewCampaignDocumentRequest,
} from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { AuditService } from '../../core/audit/audit.service';
import { processDocument, type DocumentDownload } from '../../infrastructure/storage/document-file';
import { buildDocumentKey } from '../../infrastructure/storage/storage.rules';
import { StorageService } from '../../infrastructure/storage/storage.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CampaignDocumentsRepository } from './campaign-documents.repository';
import {
  documentConflict,
  documentExtension,
  nextDocument,
  storedDocument,
  toSubmissionItem,
  type StoredDocument,
} from './campaign-documents.rules';
import { campaignNoticeTitle, invalidCampaign } from './campaigns.rules';
import { CampaignsService } from './campaigns.service';

/** Mismo 404 para todo lo que no exista o sea de otro colegio. */
export function documentNotFound(): never {
  throw new NotFoundException('No encontramos ese documento.');
}

/** El documento de una campaña, del lado de la institución (HU-114). */
@Injectable()
export class CampaignDocumentsService {
  private readonly logger = new Logger(CampaignDocumentsService.name);

  constructor(
    private readonly repository: CampaignDocumentsRepository,
    private readonly campaigns: CampaignsService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Pone o cambia el documento de la campaña.
   * @param file El PDF. Solo es obligatorio la primera vez.
   * @throws 404 si la campaña no es del colegio, 400 si falta el PDF o no lo es, y 409
   *   en Graduados o si se cambia algo que los estudiantes ya devolvieron.
   */
  async save(
    id: string,
    input: CampaignDocumentInput,
    file: { buffer: Buffer } | undefined,
  ): Promise<CampaignDetail> {
    const campaign = await this.findCampaign(id);
    if (campaign.isSystemCampaign) {
      throw new ConflictException({
        code: ErrorCode.SYSTEM_CAMPAIGN_LOCKED,
        message: 'Graduados es una campaña del sistema y no lleva documentos.',
      });
    }
    const before = storedDocument(campaign.document);
    if (!file && !before) invalidCampaign('file', 'Sube el documento en PDF.');
    const inUse = (await this.repository.countSubmissions(id)) > 0;

    let newKey: string | null = null;
    let data: Buffer | null = null;
    if (file) {
      ({ data } = await processDocument(file.buffer, false));
      newKey = buildDocumentKey(RequestContext.getTenantOrThrow().id, 'pdf');
    }
    // Se valida antes de subir nada, así un 409 no deja un archivo suelto.
    const document = nextDocument(input, before, newKey, inUse);
    if (newKey && data) await this.storage.put(newKey, data, 'application/pdf');
    try {
      await this.repository.saveDocument(id, document);
    } catch (error) {
      if (newKey) await this.deleteQuietly(newKey);
      throw error;
    }
    if (newKey && before) await this.deleteQuietly(before.fileKey);
    await this.record(AuditAction.CAMPAIGN_DOCUMENT_UPDATED, id);
    return this.campaigns.find(id);
  }

  /**
   * Quita el documento de la campaña.
   * @throws 409 `CAMPAIGN_DOCUMENT_CONFLICT` si algún estudiante ya lo devolvió.
   */
  async remove(id: string): Promise<void> {
    const document = this.requireDocument(await this.findCampaign(id));
    if ((await this.repository.countSubmissions(id)) > 0) {
      documentConflict('Ya hay estudiantes que devolvieron este documento y no se puede quitar.');
    }
    await this.repository.saveDocument(id, null);
    await this.deleteQuietly(document.fileKey);
    await this.record(AuditAction.CAMPAIGN_DOCUMENT_UPDATED, id, { removed: true });
  }

  /** El PDF que dejó la institución. */
  async download(id: string): Promise<DocumentDownload> {
    const document = this.requireDocument(await this.findCampaign(id));
    return this.read(document.name, document.fileKey);
  }

  /** Inscritos con lo que devolvieron, y cuántos hay en cada estado. */
  async list(id: string, query: CampaignDocumentQuery): Promise<CampaignDocumentReview> {
    this.requireDocument(await this.findCampaign(id));
    const { status, page, pageSize } = query;
    const [counts, { students, total }] = await Promise.all([
      this.repository.countByStatus(id),
      this.repository.listStudents(id, { status, page, pageSize }),
    ]);
    return {
      ...counts,
      students: { items: students.map(toSubmissionItem), total, page, pageSize },
    };
  }

  /** Lo que subió un estudiante. Queda en la auditoría quién lo abrió. */
  async downloadSubmission(id: string, studentId: string): Promise<DocumentDownload> {
    const { document, submission } = await this.findSubmission(id, studentId);
    if (!submission.fileKey) documentNotFound();
    const file = await this.read(document.name, submission.fileKey);
    await this.record(AuditAction.CAMPAIGN_DOCUMENT_VIEWED, id, { studentId });
    return file;
  }

  /**
   * Aprueba o devuelve lo que subió un estudiante, y le avisa.
   * Uno ya aprobado todavía se puede devolver, por si se aprobó por error.
   * @throws 400 si se devuelve sin motivo; 409 si ya no está para revisar.
   */
  async review(
    id: string,
    studentId: string,
    { status, reason }: ReviewCampaignDocumentRequest,
  ): Promise<void> {
    const returning = status === CampaignDocumentStatus.RETURNED;
    if (returning && !reason) invalidCampaign('reason', 'Escribe por qué lo devuelves.');
    const { title, document, submission } = await this.findSubmission(id, studentId);
    const reviewable =
      submission.status === CampaignDocumentStatus.IN_REVIEW ||
      (returning && submission.status === CampaignDocumentStatus.APPROVED);
    const saved =
      reviewable &&
      (await this.repository.saveReview(submission, {
        status,
        returnReason: returning ? reason! : null,
        reviewedByUserId: RequestContext.getUserOrThrow().id,
      }));
    if (!saved) documentConflict('Este documento ya cambió de estado. Actualiza la página.');

    await this.record(AuditAction.CAMPAIGN_DOCUMENT_REVIEWED, id, { studentId, status });
    try {
      await this.notifications.notifyMany([submission.student.userId], {
        type: NotificationType.CAMPAIGN_NEW,
        title: campaignNoticeTitle(
          returning ? 'Te devolvieron un documento: ' : 'Documento aprobado: ',
          title,
        ),
        body: returning
          ? 'Mira el motivo, corrígelo y vuelve a subirlo.'
          : `Tu institución aprobó "${document.name}".`,
        link: `/student/campaigns/enrollments/${CampaignOrigin.INSTITUTIONAL}/${id}`,
        tenantId: RequestContext.getTenantOrThrow().id,
      });
    } catch {
      // La revisión ya quedó guardada y se ve en Mis inscripciones.
      this.logger.warn(`No se pudo avisar la revisión de un documento de la campaña ${id}.`);
    }
  }

  private async findCampaign(id: string) {
    const campaign = await this.repository.findCampaign(id);
    if (!campaign) throw new NotFoundException('No encontramos esa campaña.');
    return campaign;
  }

  private requireDocument(campaign: { document: unknown }): StoredDocument {
    return storedDocument(campaign.document) ?? documentNotFound();
  }

  private async findSubmission(id: string, studentId: string) {
    const campaign = await this.findCampaign(id);
    const document = this.requireDocument(campaign);
    const submission = await this.repository.findSubmission(id, studentId);
    return { title: campaign.title, document, submission: submission ?? documentNotFound() };
  }

  private async read(name: string, fileKey: string): Promise<DocumentDownload> {
    const data = (await this.storage.read(fileKey)) ?? documentNotFound();
    return { data, name, extension: documentExtension(fileKey) };
  }

  /** En la auditoría solo van ids: ni el nombre del archivo ni el motivo. */
  private record(action: AuditAction, entityId: string, metadata: Record<string, unknown> = {}) {
    return this.audit.log({ action, entityType: 'campaign', entityId, metadata });
  }

  // Borrar un archivo viejo es limpieza: si falla, lo anotamos y seguimos.
  private async deleteQuietly(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch {
      this.logger.warn(`No se pudo borrar un archivo de almacenamiento: ${key}`);
    }
  }
}
