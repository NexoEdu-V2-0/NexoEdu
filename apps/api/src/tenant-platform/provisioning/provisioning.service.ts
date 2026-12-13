import { Injectable, Logger } from '@nestjs/common';
import { AuditService } from '../../core/audit/audit.service';
import {
  ACTIVATION_TOKEN_TTL_MS,
  OneTimeTokenService,
} from '../../core/auth/one-time-token.service';
import { MailService } from '../../infrastructure/mail/mail.service';
import { TenantMigrator } from '../migrations/tenant-migrator';
import { summarizeMigrationError } from '../migrations/tenant-migration.rules';
import { ProvisioningRepository, type TenantToProvision } from './provisioning.repository';
import {
  activationUrl,
  PROVISIONING_ERROR_MESSAGES,
  ProvisioningStepError,
  type ProvisioningStep,
} from './provisioning.rules';

/**
 * Deja listo un colegio recién creado (HU-22, contratos.md §7):
 * `createSchema → migrate → grantRuntimeAccess → createGraduatesCampaign → inviteAdmin → markActive`.
 *
 * Cada paso revisa si ya está hecho antes de hacerlo. Así, si algo falla a
 * mitad, `POST /tenants/:id/retry-provisioning` vuelve a llamar a `provision`
 * y retoma sin duplicar el schema, las migraciones ni la invitación.
 */
@Injectable()
export class ProvisioningService {
  private readonly logger = new Logger('Provisioning');
  // Colegios que se están preparando en este proceso. Evita que un doble clic
  // en "Reintentar" lance dos provisioning del mismo colegio a la vez.
  private readonly running = new Set<string>();

  constructor(
    private readonly repository: ProvisioningRepository,
    private readonly migrator: TenantMigrator,
    private readonly tokens: OneTimeTokenService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly webBaseUrl: string,
  ) {}

  /** Indica si el colegio se está preparando ahora mismo en esta instancia de la API. */
  isRunning(tenantId: string): boolean {
    return this.running.has(tenantId);
  }

  /**
   * Corre los pasos pendientes del colegio. Nunca lanza: si un paso falla,
   * deja el colegio en ERROR con un mensaje corto y el detalle va al log.
   * Por eso se puede llamar sin `await` desde el controlador (en S3 pasa a una cola).
   * @param tenantId colegio en estado PROVISIONING.
   */
  async provision(tenantId: string): Promise<void> {
    if (this.running.has(tenantId)) return;
    this.running.add(tenantId);
    try {
      await this.runSteps(tenantId);
    } catch (error) {
      await this.fail(tenantId, error);
    } finally {
      this.running.delete(tenantId);
    }
  }

  private async runSteps(tenantId: string): Promise<void> {
    const tenant = await this.repository.findTenant(tenantId);
    // Si ya está ACTIVE (o lo desactivaron), no hay nada que preparar.
    if (!tenant || tenant.status !== 'PROVISIONING') return;

    await this.step('CREATE_SCHEMA', () => this.repository.createSchema(tenant.schemaName));
    await this.step('MIGRATE', () => this.migrate(tenant.schemaName));
    await this.step('GRANT_RUNTIME_ACCESS', () =>
      this.repository.grantRuntimeAccess(tenant.schemaName),
    );
    await this.step('GRADUATES_CAMPAIGN', () => this.createGraduatesCampaign());
    await this.step('INVITE_ADMIN', () => this.inviteAdmin(tenant));
    await this.step('MARK_ACTIVE', () => this.repository.markActive(tenant.id));
    this.logger.log(`Colegio ${tenant.id} listo (${tenant.schemaName})`);
  }

  /** Corre un paso y, si falla, recuerda cuál fue para elegir el mensaje. */
  private async step(step: ProvisioningStep, run: () => Promise<void>): Promise<void> {
    try {
      await run();
    } catch (error) {
      throw new ProvisioningStepError(step, error);
    }
  }

  /** Aplica las migraciones tenant. migrateSchema no lanza al fallar: devuelve FAILED. */
  private async migrate(schemaName: string): Promise<void> {
    const report = await this.migrator.migrateSchema(schemaName);
    if (report.result === 'FAILED') throw new Error(report.error ?? 'La migración falló');
  }

  /** Paso reservado para la campaña Graduados. */
  private createGraduatesCampaign(): Promise<void> {
    // TODO(HU-46, S3): este paso se quita en S3, porque la campaña Graduados la
    // crea la migración tenant con INSERT … ON CONFLICT (AGENTS §6).
    return Promise.resolve();
  }

  /**
   * Manda el enlace de activación al primer admin. Se salta si el admin ya
   * activó su cuenta o si ya tiene un enlace vigente (un reintento no le
   * manda un segundo correo).
   */
  private async inviteAdmin(tenant: TenantToProvision): Promise<void> {
    const admin = await this.repository.findFirstAdmin(tenant.id);
    if (!admin) throw new Error('El colegio no tiene administrador');
    if (admin.status !== 'PENDING_ACTIVATION') return;
    if (await this.tokens.hasValid(admin.id, 'ACTIVATION')) return;

    const token = await this.tokens.issue(admin.id, 'ACTIVATION', ACTIVATION_TOKEN_TTL_MS);
    try {
      await this.mail.send({
        to: admin.email,
        template: 'ADMIN_INVITATION',
        data: { schoolName: tenant.name, activationUrl: activationUrl(this.webBaseUrl, token) },
      });
    } catch (error) {
      // Si el correo no salió, cerramos el enlace: si no, el reintento vería
      // un enlace vigente, se saltaría este paso y el admin nunca lo recibiría.
      await this.tokens.revokeAll(admin.id, 'ACTIVATION');
      throw error;
    }
    await this.audit.log({
      action: 'ADMIN_INVITED',
      entityType: 'user',
      entityId: admin.id,
      tenantId: tenant.id,
    });
  }

  /** Deja el colegio en ERROR. El detalle va al log; al colegio, solo el mensaje fijo. */
  private async fail(tenantId: string, error: unknown): Promise<void> {
    const step = error instanceof ProvisioningStepError ? error.step : 'MARK_ACTIVE';
    const cause = error instanceof ProvisioningStepError ? error.cause : error;
    // summarizeMigrationError quita las URLs de conexión (traen la contraseña).
    this.logger.error(`Colegio ${tenantId}, paso ${step}: ${summarizeMigrationError(cause)}`);
    try {
      await this.repository.markError(tenantId, PROVISIONING_ERROR_MESSAGES[step]);
    } catch (markError) {
      // Si ni esto se pudo guardar, el colegio queda en PROVISIONING y el
      // superadmin puede reintentarlo igual (ver TenantsService.retry).
      this.logger.error(
        `No se pudo marcar ERROR en ${tenantId}: ${summarizeMigrationError(markError)}`,
      );
    }
  }
}
