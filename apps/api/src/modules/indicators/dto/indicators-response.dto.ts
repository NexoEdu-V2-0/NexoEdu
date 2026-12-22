import { ApiProperty } from '@nestjs/swagger';
import type {
  DistrictIndicators,
  RecalculateIndicatorsResponse,
  SchoolIndicators,
} from '@nexoedu/shared';

// La forma de cada bloque está documentada en @nexoedu/shared/indicators.ts; aquí
// solo se nombran para no repetir todos los tipos como clases.
const block = { type: 'object', additionalProperties: true } as const;
const list = { type: 'array', items: block } as const;

/** Bloques que comparten los dos tableros. */
class IndicatorBlocksDto {
  @ApiProperty() from!: string;
  @ApiProperty() to!: string;
  @ApiProperty({ type: String, nullable: true }) lastMetricDate!: string | null;
}

/** Respuesta de `GET /indicators/school` en Swagger. */
export class SchoolIndicatorsDto extends IndicatorBlocksDto implements SchoolIndicators {
  @ApiProperty({ format: 'uuid' }) tenantId!: string;
  @ApiProperty(block) studentsTotal!: SchoolIndicators['studentsTotal'];
  @ApiProperty(block) studentsByStatus!: SchoolIndicators['studentsByStatus'];
  @ApiProperty(block) freshness!: SchoolIndicators['freshness'];
  @ApiProperty(block) graduates!: SchoolIndicators['graduates'];
  @ApiProperty(block) alumniOccupation!: SchoolIndicators['alumniOccupation'];
  @ApiProperty(list) campaigns!: SchoolIndicators['campaigns'];
}

/** Respuesta de `GET /indicators/district` en Swagger. */
export class DistrictIndicatorsDto extends IndicatorBlocksDto implements DistrictIndicators {
  @ApiProperty({ type: Number, nullable: true }) localityId!: number | null;
  @ApiProperty({ type: String, nullable: true }) campaignId!: string | null;
  @ApiProperty() activeSchools!: number;
  @ApiProperty(block) studentsTotal!: DistrictIndicators['studentsTotal'];
  @ApiProperty(block) studentsByStatus!: DistrictIndicators['studentsByStatus'];
  @ApiProperty(block) freshness!: DistrictIndicators['freshness'];
  @ApiProperty(block) graduates!: DistrictIndicators['graduates'];
  @ApiProperty(block) alumniOccupation!: DistrictIndicators['alumniOccupation'];
  @ApiProperty(list) campaigns!: DistrictIndicators['campaigns'];
  @ApiProperty(list) schools!: DistrictIndicators['schools'];
}

/** Respuesta 202 de `POST /indicators/recalculate`. */
export class RecalculateIndicatorsResponseDto implements RecalculateIndicatorsResponse {
  @ApiProperty({ example: '2026-12-28' }) metricDate!: string;
}
