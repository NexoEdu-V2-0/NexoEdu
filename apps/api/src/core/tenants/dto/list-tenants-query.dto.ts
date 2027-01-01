import { ApiPropertyOptional } from '@nestjs/swagger';
import { TenantStatus, type PageQuery } from '@nexoedu/shared';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { TENANT_SORT_VALUES } from '../tenants.rules';

/** Filtros de `GET /tenants` (contratos §6.2, HU-23). */
export class ListTenantsQueryDto implements PageQuery {
  @ApiPropertyOptional({ default: 1, minimum: 1, description: 'Número de página, desde 1.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({
    default: 20,
    minimum: 1,
    maximum: 100,
    description: 'Cantidad de elementos por página.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 20;

  @ApiPropertyOptional({
    description: 'Parte del nombre o inicio del código DANE.',
    example: 'Simón',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(150)
  search?: string;

  @ApiPropertyOptional({
    enum: TenantStatus,
    enumName: 'TenantStatus',
    description: 'Solo instituciones en este estado.',
  })
  @IsOptional()
  @IsIn(Object.values(TenantStatus))
  status?: TenantStatus;

  @ApiPropertyOptional({ minimum: 1, description: 'Localidad del barrio de la institución.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  localityId?: number;

  @ApiPropertyOptional({
    enum: TENANT_SORT_VALUES,
    default: 'name',
    description: 'Orden por `name`, `daneCode` o `createdAt`; con `-` delante es descendente.',
  })
  @IsOptional()
  @IsIn(TENANT_SORT_VALUES)
  sort?: string;
}
