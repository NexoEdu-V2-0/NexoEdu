import { ApiPropertyOptional } from '@nestjs/swagger';
import type { StudentHistoryQuery } from '@nexoedu/shared';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

/**
 * Paginación de `GET /students/:id/history` (HU-32). No declara `sort` ni `search`
 * a propósito: el orden es fijo y `forbidNonWhitelisted` responde 400 si llegan.
 */
export class StudentHistoryQueryDto implements StudentHistoryQuery {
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
}
