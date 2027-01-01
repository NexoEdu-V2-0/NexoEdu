import { ApiProperty } from '@nestjs/swagger';
import type { MySchool, SchoolInfo, TenantStatus } from '@nexoedu/shared';

/** Barrio del colegio (solo para Swagger). */
class SchoolNeighborhoodDto {
  @ApiProperty()
  id!: number;

  @ApiProperty()
  name!: string;
}

/** Datos de contacto del colegio en la respuesta (solo para Swagger). */
export class SchoolInfoDto implements SchoolInfo {
  @ApiProperty()
  name!: string;

  @ApiProperty({ type: String, nullable: true, description: 'Nombre del rector o rectora.' })
  principalName!: string | null;

  @ApiProperty({ type: String, nullable: true })
  address!: string | null;

  @ApiProperty({ type: SchoolNeighborhoodDto })
  neighborhood!: SchoolNeighborhoodDto;

  @ApiProperty({ type: String, nullable: true })
  phone!: string | null;

  @ApiProperty({ type: String, nullable: true })
  email!: string | null;

  @ApiProperty({ type: String, nullable: true })
  website!: string | null;

  @ApiProperty({ type: String, nullable: true, description: 'URL firmada o null.' })
  logoUrl!: string | null;
}

/** Localidad del colegio (solo para Swagger). */
class SchoolLocalityDto {
  @ApiProperty()
  id!: number;

  @ApiProperty()
  name!: string;
}

/** Lo que recibe el admin del colegio (solo para Swagger). */
export class MySchoolDto extends SchoolInfoDto implements MySchool {
  @ApiProperty()
  daneCode!: string;

  @ApiProperty({ enum: ['PROVISIONING', 'ACTIVE', 'INACTIVE', 'ERROR'], enumName: 'TenantStatus' })
  status!: TenantStatus;

  @ApiProperty({ type: SchoolLocalityDto })
  locality!: SchoolLocalityDto;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}
