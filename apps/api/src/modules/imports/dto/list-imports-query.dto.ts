import { ApiPropertyOptional } from '@nestjs/swagger';
import type { PageQuery } from '@nexoedu/shared';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

/** Página que se pide de `GET /imports`. El historial no tiene búsqueda ni orden propios. */
export class ListImportsQueryDto implements Pick<PageQuery, 'page' | 'pageSize'> {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 20;
}
