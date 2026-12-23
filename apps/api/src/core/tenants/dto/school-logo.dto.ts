import { ApiProperty } from '@nestjs/swagger';
import type { SchoolLogo } from '@nexoedu/shared';

/** Logo del colegio en la respuesta (solo para Swagger). */
export class SchoolLogoDto implements SchoolLogo {
  @ApiProperty({ type: String, nullable: true, description: 'URL firmada o null.' })
  logoUrl!: string | null;
}
