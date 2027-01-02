import { Injectable, Logger } from '@nestjs/common';
import { AuditAction, CampaignScope } from '@nexoedu/shared';
import { AuditService } from '../../core/audit/audit.service';
import { StorageService } from '../../infrastructure/storage/storage.service';
import { CampaignDocumentsRepository } from './campaign-documents.repository';
import { isPurgeable } from './campaign-documents.rules';
import { FollowUpRepository } from './follow-up.repository';

/** Conteos de una corrida, para el log del script y del cron. */
export interface DocumentPurgeResult {
  deleted: number;
  failed: number;
}

/** Borra lo que subieron los estudiantes cuando ya no hace falta (ADR 0019). */
@Injectable()
export class DocumentPurgeService {
  private readonly logger = new Logger(DocumentPurgeService.name);

  constructor(
    private readonly repository: CampaignDocumentsRepository,
    private readonly followUp: FollowUpRepository,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Recorre los colegios activos y borra los archivos vencidos. Si uno falla, sigue:
   * la próxima corrida lo vuelve a intentar.
   * @param now Instante actual; se puede fijar en pruebas.
   */
  async run(now = new Date()): Promise<DocumentPurgeResult> {
    const result = { deleted: 0, failed: 0 };
    const schools = await this.followUp.listScopeSchools({
      scope: CampaignScope.ALL,
      scopeLocalityIds: [],
      scopeTenantIds: [],
    });
    for (const school of schools) {
      try {
        const deleted = await this.purgeSchool(school.schemaName, now, result);
        if (deleted === 0) continue;
        result.deleted += deleted;
        await this.audit.log({
          action: AuditAction.CAMPAIGN_DOCUMENTS_PURGED,
          tenantId: school.id,
          metadata: { files: deleted },
        });
      } catch {
        result.failed++;
        this.logger.error(`Falló el borrado de documentos del colegio ${school.id}`);
      }
    }
    return result;
  }

  private async purgeSchool(schemaName: string, now: Date, result: DocumentPurgeResult) {
    const files = await this.repository.listStoredFiles(schemaName);
    let deleted = 0;
    for (const { id, fileKey, campaign } of files) {
      if (!fileKey || !isPurgeable(campaign, now)) continue;
      try {
        // Primero el archivo: si falla, la clave sigue ahí para reintentarlo.
        await this.storage.delete(fileKey);
        await this.repository.clearFileKey(schemaName, id, fileKey);
        deleted++;
      } catch {
        result.failed++;
        this.logger.warn('No se pudo borrar un documento vencido.');
      }
    }
    return deleted;
  }
}
