import { Module } from '@nestjs/common';
import { CatalogsModule } from '../catalogs/catalogs.module';
import { ProvisioningModule } from '../../tenant-platform/provisioning/provisioning.module';
import { TenantsController } from './tenants.controller';
import { TenantsRepository } from './tenants.repository';
import { TenantsService } from './tenants.service';

/** Colegios (superadmin). En S1 · HU-23 se agregan la lista y el detalle. */
@Module({
  imports: [CatalogsModule, ProvisioningModule],
  controllers: [TenantsController],
  providers: [TenantsService, TenantsRepository],
})
export class TenantsModule {}
