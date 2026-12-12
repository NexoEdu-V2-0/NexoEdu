import { Module } from '@nestjs/common';
import { loadMailConfig, loadMigrationConfig } from '../../config/env';
import { AuditService } from '../../core/audit/audit.service';
import { AuthModule } from '../../core/auth/auth.module';
import { OneTimeTokenService } from '../../core/auth/one-time-token.service';
import { CorePrismaService } from '../../core/prisma/core-prisma.service';
import { MailService } from '../../infrastructure/mail/mail.service';
import { TenantMigrationsModule } from '../migrations/tenant-migrations.module';
import { TenantMigrator } from '../migrations/tenant-migrator';
import { ProvisioningRepository } from './provisioning.repository';
import { ProvisioningService } from './provisioning.service';

/**
 * Provisioning de colegios (HU-22). Lo usa TenantsModule.
 *
 * Ojo: necesita DIRECT_URL (crear el schema y migrarlo) y WEB_BASE_URL (el
 * enlace de la invitación). Si faltan, la API no arranca y lo dice.
 */
@Module({
  imports: [TenantMigrationsModule, AuthModule],
  providers: [
    {
      provide: ProvisioningRepository,
      useFactory: (db: CorePrismaService) =>
        new ProvisioningRepository(db, loadMigrationConfig().directUrl),
      inject: [CorePrismaService],
    },
    {
      provide: ProvisioningService,
      useFactory: (
        repository: ProvisioningRepository,
        migrator: TenantMigrator,
        tokens: OneTimeTokenService,
        mail: MailService,
        audit: AuditService,
      ) =>
        new ProvisioningService(
          repository,
          migrator,
          tokens,
          mail,
          audit,
          loadMailConfig().webBaseUrl,
        ),
      inject: [
        ProvisioningRepository,
        TenantMigrator,
        OneTimeTokenService,
        MailService,
        AuditService,
      ],
    },
  ],
  exports: [ProvisioningService],
})
export class ProvisioningModule {}
