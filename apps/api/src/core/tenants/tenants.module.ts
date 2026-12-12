import { Module } from '@nestjs/common';
import { CatalogsModule } from '../catalogs/catalogs.module';
import { ProvisioningModule } from '../../tenant-platform/provisioning/provisioning.module';
import { TenantsController } from './tenants.controller';
import { TenantsRepository } from './tenants.repository';
import { TenantsService } from './tenants.service';

/** Colegios (superadmin): alta y provisioning (HU-22), lista y detalle (HU-23). */
@Module({
  imports: [CatalogsModule, ProvisioningModule],
  controllers: [TenantsController],
  providers: [TenantsService, TenantsRepository],
})
export class TenantsModule {}
