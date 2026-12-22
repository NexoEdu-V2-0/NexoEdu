import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CatalogsModule } from '../catalogs/catalogs.module';
import { ProvisioningModule } from '../../tenant-platform/provisioning/provisioning.module';
import { TenantAdminsController } from './tenant-admins.controller';
import { TenantAdminsService } from './tenant-admins.service';
import { TenantsController } from './tenants.controller';
import { TenantsRepository } from './tenants.repository';
import { TenantsService } from './tenants.service';

/** Colegios (superadmin): alta y provisioning (HU-22), lista y detalle (HU-23), admins (HU-24) y edición y estado (HU-25). */
@Module({
  imports: [CatalogsModule, ProvisioningModule, AuthModule],
  controllers: [TenantsController, TenantAdminsController],
  providers: [TenantsService, TenantAdminsService, TenantsRepository],
})
export class TenantsModule {}
