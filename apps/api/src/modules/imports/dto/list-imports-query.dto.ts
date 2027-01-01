import { ApiPropertyOptional } from '@nestjs/swagger';
import { ImportStatus, type ImportSortField, type ListImportsQuery } from '@nexoedu/shared';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { DEFAULT_IMPORT_SORT, IMPORT_SORT_VALUES } from '../imports-list.rules';

/** Filtros y orden de `GET /imports` (historial de cargas, HU-37 y HU-40). */
export class ListImportsQueryDto implements ListImportsQuery {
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

  @ApiPropertyOptional({ description: 'Parte del nombre del archivo (sin distinguir mayúsculas).' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    enum: Object.values(ImportStatus),
    enumName: 'ImportStatus',
    description: 'Solo los lotes en este estado.',
  })
  @IsOptional()
  @IsIn(Object.values(ImportStatus))
  status?: ImportStatus;

  @ApiPropertyOptional({
    enum: IMPORT_SORT_VALUES,
    default: DEFAULT_IMPORT_SORT,
    description: 'Campo de orden; con `-` delante es descendente.',
  })
  @IsOptional()
  @IsIn(IMPORT_SORT_VALUES, { message: 'El orden no es válido.' })
  sort?: ImportSortField | `-${ImportSortField}`;
}
