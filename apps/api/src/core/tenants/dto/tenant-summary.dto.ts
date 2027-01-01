import { ApiProperty } from '@nestjs/swagger';
import { TenantStatus, type TenantSummary } from '@nexoedu/shared';

/** Localidad de un colegio, para Swagger. */
class TenantLocalityDto {
  @ApiProperty()
  id!: number;

  @ApiProperty()
  name!: string;
}

/** `TenantSummary` publicado en Swagger. */
export class TenantSummaryDto implements TenantSummary {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ example: '108001000001' })
  daneCode!: string;

  @ApiProperty({ enum: TenantStatus, enumName: 'TenantStatus' })
  status!: TenantStatus;

  @ApiProperty({ type: TenantLocalityDto })
  locality!: TenantLocalityDto;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'URL firmada del logo de la institución, que vence; `null` si no tiene.',
  })
  logoUrl!: string | null;
}
