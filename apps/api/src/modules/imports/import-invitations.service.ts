import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { ImportInvitationStatus } from '@nexoedu/shared';
import { RequestContext, runWithRequestContext } from '../../common/context/request-context';
import { AuditService } from '../../core/audit/audit.service';
import { ActivationService } from '../../core/auth/activation.service';
import type { MailData } from '../../infrastructure/mail/mail-template.hooks';
import { MailService } from '../../infrastructure/mail/mail.service';
import { TenantSchemaService } from '../../tenant-platform/tenant-schema.service';
import { StudentIdentityService } from '../students/student-identity.service';
import {
  invitationJobId,
  toInvitationCounts,
  type InvitationCounts,
} from './import-invitations.rules';
import {
  ImportInvitationsRepository,
  type RetryableInvitation,
} from './import-invitations.repository';

/** Una invitación lista para encolar. */
export interface InvitationToSend {
  userId: string;
  email: string;
  attempts: number;
}

/** Cuántos trabajos se consultan a la vez en Redis al reintentar. */
const JOB_LOOKUP_BLOCK = 500;

/**
 * Invitaciones de los lotes (HU-39): las encola, anota lo que pasó con cada
 * correo y reenvía las que fallaron o se perdieron.
 */
@Injectable()
export class ImportInvitationsService implements OnModuleInit {
  private readonly logger = new Logger(ImportInvitationsService.name);
  /**
   * Lotes que este proceso está encolando ahora mismo. Sus PENDING todavía no
   * tienen trabajo en la cola y un reintento las tomaría por perdidas. Basta con
   * memoria porque la API es un solo proceso.
   */
  private readonly sending = new Set<string>();

  constructor(
    private readonly repository: ImportInvitationsRepository,
    private readonly activation: ActivationService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly identities: StudentIdentityService,
    private readonly tenantSchemas: TenantSchemaService,
  ) {}

  /** Escucha el resultado de las invitaciones que salieron de un lote. */
  onModuleInit(): void {
    this.mail.registerTemplateHooks('STUDENT_INVITATION', {
      onSent: (data) => this.record(data, 'SENT'),
      onSkipped: (data) => this.record(data, 'SKIPPED'),
      onFailed: (data) => this.record(data, 'FAILED'),
    });
  }

  /** Conteos por lote; los lotes anteriores a HU-39 no tienen y no aparecen. */
  async countByBatch(batchIds: string[]): Promise<Map<string, InvitationCounts>> {
    if (batchIds.length === 0) return new Map();
    return toInvitationCounts(await this.repository.countByStatus(batchIds));
  }

  /**
   * Marca el lote como "encolando" mientras corre `work`.
   * @returns lo que devuelva `work`.
   */
  async whileSending<T>(batchId: string, work: () => Promise<T>): Promise<T> {
    this.sending.add(batchId);
    try {
      return await work();
    } finally {
      this.sending.delete(batchId);
    }
  }

  /**
   * Encola una invitación por una. Ningún fallo se propaga: los estudiantes ya
   * están guardados, así que la fila queda FAILED y se puede reintentar.
   */
  async send(batchId: string, invitations: InvitationToSend[]): Promise<void> {
    const { id: tenantId } = RequestContext.getTenantOrThrow();
    for (const { userId, email, attempts } of invitations) {
      try {
        await this.activation.enqueueStudentInvitation({
          userId,
          email,
          tenantId,
          batchId,
          jobId: invitationJobId(batchId, userId, attempts),
        });
      } catch {
        this.logger.error('No se pudo enviar la invitación de un estudiante importado.');
        // Sin Redis onFailed ya la dejó FAILED y este update no encuentra nada.
        await this.repository
          .close(batchId, userId, 'FAILED')
          .catch(() => this.logger.error('No se pudo marcar una invitación como fallida.'));
        await this.audit
          .log({
            action: 'MAIL_FAILED',
            entityType: 'mail',
            metadata: { template: 'STUDENT_INVITATION' },
          })
          .catch(() => this.logger.error('No se pudo registrar el fallo de la invitación.'));
      }
    }
  }

  /**
   * Vuelve a encolar las FAILED y las PENDING cuyo trabajo ya no existe (el Redis
   * gratis de Render no guarda en disco). Una PENDING con trabajo vivo puede estar
   * esperando el cupo diario y no se toca.
   * @returns cuántas se volvieron a encolar.
   */
  async retry(batchId: string): Promise<number> {
    if (this.sending.has(batchId)) return 0;
    return this.whileSending(batchId, async () => {
      const lost = await this.findLost(batchId, await this.repository.findRetryable(batchId));
      const emails = await this.identities.findEmailsByUserIds(lost.map((row) => row.userId));
      const claimed: InvitationToSend[] = [];
      for (const row of lost) {
        const email = emails.get(row.userId);
        if (!email || !(await this.repository.claim(row))) continue;
        claimed.push({ userId: row.userId, email, attempts: row.attempts + 1 });
      }
      await this.send(batchId, claimed);
      return claimed.length;
    });
  }

  /** De las candidatas, las que no tienen ningún correo en camino. */
  private async findLost(
    batchId: string,
    rows: RetryableInvitation[],
  ): Promise<RetryableInvitation[]> {
    const lost: RetryableInvitation[] = [];
    for (let start = 0; start < rows.length; start += JOB_LOOKUP_BLOCK) {
      const block = rows.slice(start, start + JOB_LOOKUP_BLOCK);
      const alive = await Promise.all(
        block.map((row) =>
          row.status === 'PENDING'
            ? this.mail.hasJob(invitationJobId(batchId, row.userId, row.attempts))
            : false,
        ),
      );
      lost.push(...block.filter((_, index) => !alive[index]));
    }
    return lost;
  }

  /**
   * Anota el resultado de un correo. Corre en el worker, sin petición: el colegio
   * sale del `tenantId` del trabajo. La invitación individual no trae `batchId`.
   */
  private async record(
    { batchId, userId, tenantId }: MailData,
    status: Exclude<ImportInvitationStatus, 'PENDING'>,
  ): Promise<void> {
    if (!batchId || !userId || !tenantId) return;
    const schemaName = await this.tenantSchemas.findSchemaName(tenantId);
    if (!schemaName) return;
    await runWithRequestContext(
      {
        correlationId: randomUUID(),
        ip: '',
        tenant: { id: tenantId, schemaName, accessMode: 'NORMAL' },
      },
      () => this.repository.close(batchId, userId, status),
    );
  }
}
