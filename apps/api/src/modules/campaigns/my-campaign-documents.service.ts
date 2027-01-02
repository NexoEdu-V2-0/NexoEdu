import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { AuditAction, ErrorCode, type MyCampaignDocument } from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { AuditService } from '../../core/audit/audit.service';
import { processDocument, type DocumentDownload } from '../../infrastructure/storage/document-file';
import { buildDocumentKey } from '../../infrastructure/storage/storage.rules';
import { StorageService } from '../../infrastructure/storage/storage.service';
import { CampaignDocumentsRepository } from './campaign-documents.repository';
import {
  canSubmitDocument,
  documentConflict,
  documentExtension,
  storedDocument,
  toMyCampaignDocument,
} from './campaign-documents.rules';
import { documentNotFound } from './campaign-documents.service';

/** El documento de una campaña, del lado del estudiante inscrito (HU-114). */
@Injectable()
export class MyCampaignDocumentsService {
  private readonly logger = new Logger(MyCampaignDocumentsService.name);

  constructor(
    private readonly repository: CampaignDocumentsRepository,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  /** El PDF que dejó la institución. 404 si no está inscrito en la campaña. */
  async download(userId: string, campaignId: string): Promise<DocumentDownload> {
    const { document } = await this.findEnrolled(userId, campaignId);
    return this.read(document.name, document.fileKey);
  }

  /** Lo que subió él mismo. 404 si no ha subido nada o ya se borró. */
  async downloadOwn(userId: string, campaignId: string): Promise<DocumentDownload> {
    const { document, submission } = await this.findEnrolled(userId, campaignId);
    return this.read(document.name, submission?.fileKey ?? documentNotFound());
  }

  /**
   * Sube el documento lleno o firmado; queda en revisión.
   * @param file PDF o foto, en memoria.
   * @throws 404 si no está inscrito, 400 si falta el archivo o no es PDF ni foto, y 409
   *   `CAMPAIGN_DOCUMENT_CONFLICT` si está en revisión, aprobado o se venció la fecha.
   */
  async submit(
    userId: string,
    campaignId: string,
    file: { buffer: Buffer } | undefined,
  ): Promise<MyCampaignDocument> {
    const { studentId, campaign, submission } = await this.findEnrolled(userId, campaignId);
    if (!canSubmitDocument(campaign, submission, new Date())) this.cannotSubmit();
    if (!file) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Elige el archivo que vas a subir.',
      });
    }
    const { data, extension } = await processDocument(file.buffer, true);
    const key = buildDocumentKey(RequestContext.getTenantOrThrow().id, extension);
    await this.storage.put(key, data, extension === 'pdf' ? 'application/pdf' : 'image/webp');
    let saved = false;
    try {
      saved = await this.repository.saveSubmission(campaignId, studentId, key);
    } finally {
      // Si no quedó guardado en la base, el archivo no puede quedarse suelto.
      if (!saved) await this.deleteQuietly(key);
    }
    if (!saved) this.cannotSubmit();
    if (submission?.fileKey) await this.deleteQuietly(submission.fileKey);

    await this.audit.log({
      action: AuditAction.CAMPAIGN_DOCUMENT_SUBMITTED,
      entityType: 'campaign',
      entityId: campaignId,
      metadata: { studentId },
    });
    const after = await this.findEnrolled(userId, campaignId);
    return toMyCampaignDocument(after.campaign, after.submission, new Date())!;
  }

  private cannotSubmit(): never {
    documentConflict(
      'Este documento no se puede subir ahora. Actualiza la página para ver su estado.',
    );
  }

  private async findEnrolled(userId: string, campaignId: string) {
    const found = (await this.repository.findEnrolled(userId, campaignId)) ?? documentNotFound();
    const document = storedDocument(found.campaign.document) ?? documentNotFound();
    return { ...found, document };
  }

  private async read(name: string, fileKey: string): Promise<DocumentDownload> {
    const data = (await this.storage.read(fileKey)) ?? documentNotFound();
    return { data, name, extension: documentExtension(fileKey) };
  }

  private async deleteQuietly(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch {
      this.logger.warn(`No se pudo borrar un archivo de almacenamiento: ${key}`);
    }
  }
}
