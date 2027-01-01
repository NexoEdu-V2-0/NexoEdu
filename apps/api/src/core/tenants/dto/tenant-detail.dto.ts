import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  UserStatus,
  type PageResult,
  type TenantAdmin,
  type TenantDetail,
  type TenantSummary,
} from '@nexoedu/shared';
import { TenantSummaryDto } from './tenant-summary.dto';

/** Administrador de un colegio, para Swagger. */
export class TenantAdminDto implements TenantAdmin {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty({ enum: UserStatus, enumName: 'UserStatus' })
  status!: UserStatus;
}

/** Barrio del colegio, para Swagger. */
class TenantNeighborhoodDto {
  @ApiProperty()
  id!: number;

  @ApiProperty()
  name!: string;
}

/** `TenantDetail` publicado en Swagger. */
export class TenantDetailDto extends TenantSummaryDto implements TenantDetail {
  @ApiProperty({ type: TenantNeighborhoodDto })
  neighborhood!: TenantNeighborhoodDto;

  @ApiProperty({ type: String, nullable: true, description: 'Nombre del rector o rectora.' })
  principalName!: string | null;

  @ApiProperty({ type: String, nullable: true })
  address!: string | null;

  @ApiProperty({ type: String, nullable: true })
  phone!: string | null;

  @ApiProperty({
    type: String,
    format: 'email',
    nullable: true,
    description: 'Correo de contacto de la institución, no de un usuario.',
  })
  email!: string | null;

  @ApiProperty({ type: String, nullable: true })
  website!: string | null;

  @ApiProperty({ type: [TenantAdminDto] })
  admins!: TenantAdminDto[];

  @ApiProperty({ description: 'Estudiantes de la institución; 0 mientras no esté ACTIVE.' })
  studentCount!: number;

  @ApiPropertyOptional({ type: String, nullable: true, example: '20261211220754_tenant_init' })
  schemaVersion!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  provisioningError!: string | null;
}

/** Página de colegios publicada en Swagger. */
export class TenantPageDto implements PageResult<TenantSummary> {
  @ApiProperty({ type: [TenantSummaryDto] })
  items!: TenantSummaryDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;
}
