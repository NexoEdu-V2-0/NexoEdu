import { Module } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { CatalogsController } from './catalogs.controller';
import { CatalogsRepository } from './catalogs.repository';

/**
 * Módulo de catálogos. Exporta solo CatalogService: los demás módulos validan
 * códigos con `assertValid()` y nunca tocan el repositorio directamente.
 */
@Module({
  controllers: [CatalogsController],
  providers: [CatalogService, CatalogsRepository],
  exports: [CatalogService],
})
export class CatalogsModule {}
