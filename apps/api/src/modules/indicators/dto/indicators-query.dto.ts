import { ApiPropertyOptional } from '@nestjs/swagger';
import type { DistrictIndicatorsQuery, IndicatorsQuery } from '@nexoedu/shared';
import { Type } from 'class-transformer';
import { IsInt, IsISO8601, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';

const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

/** Rango de fechas de `GET /indicators/school` (contratos §6.2). */
export class IndicatorsQueryDto implements IndicatorsQuery {
  @ApiPropertyOptional({ example: '2026-10-01', description: 'Desde este día (Bogotá), incluido.' })
  @IsOptional()
  @Matches(DATE_FORMAT, { message: 'from debe tener el formato YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'Hasta este día (Bogotá), incluido.' })
  @IsOptional()
  @Matches(DATE_FORMAT, { message: 'to debe tener el formato YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  to?: string;
}

/** Filtros de `GET /indicators/district`. */
export class DistrictIndicatorsQueryDto
  extends IndicatorsQueryDto
  implements DistrictIndicatorsQuery
{
  @ApiPropertyOptional({ description: 'Localidad (id de catálogo).' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(32767)
  localityId?: number;

  @ApiPropertyOptional({ format: 'uuid', description: 'Campaña distrital.' })
  @IsOptional()
  @IsUUID()
  campaignId?: string;
}
