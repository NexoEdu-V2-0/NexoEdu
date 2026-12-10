import { ApiProperty } from '@nestjs/swagger';
import type { CatalogItem, CatalogsResponse, Locality, Neighborhood } from '@nexoedu/shared';

// Estas clases existen solo para que Swagger dibuje la respuesta de GET /catalogs.
// Implementan los tipos de @nexoedu/shared: si el contrato cambia, esto deja de compilar.

/** Item de catálogo con clave natural (tipo de documento, género o grado). */
export class CatalogItemDto implements CatalogItem {
  @ApiProperty({ example: 'CC' })
  code!: string;

  @ApiProperty({ example: 'Cédula de ciudadanía' })
  name!: string;
}

/** Localidad de Barranquilla. */
export class LocalityDto implements Locality {
  @ApiProperty({ example: 5 })
  id!: number;

  @ApiProperty({ example: 'riomar' })
  code!: string;

  @ApiProperty({ example: 'Riomar' })
  name!: string;
}

/** Barrio de Barranquilla con la localidad a la que pertenece. */
export class NeighborhoodDto implements Neighborhood {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 3 })
  localityId!: number;

  @ApiProperty({ example: 'Alfonso López' })
  name!: string;

  @ApiProperty({ example: 'alfonso-lopez' })
  code!: string;
}

/** Respuesta de GET /catalogs. */
export class CatalogsResponseDto implements CatalogsResponse {
  @ApiProperty({ type: [CatalogItemDto] })
  documentTypes!: CatalogItemDto[];

  @ApiProperty({ type: [CatalogItemDto] })
  genders!: CatalogItemDto[];

  @ApiProperty({ type: [CatalogItemDto], description: 'Ordenados por sort_order' })
  grades!: CatalogItemDto[];

  @ApiProperty({ type: [LocalityDto] })
  localities!: LocalityDto[];

  @ApiProperty({ type: [NeighborhoodDto] })
  neighborhoods!: NeighborhoodDto[];
}
