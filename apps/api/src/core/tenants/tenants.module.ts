import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CatalogsModule } from '../catalogs/catalogs.module';
import { StorageModule } from '../../infrastructure/storage/storage.module';
import { ProvisioningModule } from '../../tenant-platform/provisioning/provisioning.module';
import { SchoolInfoController } from './school-info.controller';
import { SchoolInfoService } from './school-info.service';
import { SchoolLogoController } from './school-logo.controller';
import { SchoolLogoService } from './school-logo.service';
import { TenantAdminsController } from './tenant-admins.controller';
import { TenantAdminsService } from './tenant-admins.service';
import { TenantsController } from './tenants.controller';
import { TenantsRepository } from './tenants.repository';
import { TenantsService } from './tenants.service';

/** Colegios (superadmin): alta y provisioning (HU-22), lista y detalle (HU-23), admins (HU-24) y edición y estado (HU-25). El logo (HU-26) es del admin del colegio y los datos de contacto (HU-89) los consulta el estudiante. */
@Module({
  imports: [CatalogsModule, ProvisioningModule, AuthModule, StorageModule],
  controllers: [
    TenantsController,
    TenantAdminsController,
    SchoolLogoController,
    SchoolInfoController,
  ],
  providers: [
    TenantsService,
    TenantAdminsService,
    SchoolLogoService,
    SchoolInfoService,
    TenantsRepository,
  ],
})
export class TenantsModule {}
