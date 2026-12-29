import { ApiProperty } from '@nestjs/swagger';
import type { CreateTenantRequest } from '@nexoedu/shared';
import { Transform } from 'class-transformer';
import { IsEmail, IsInt, IsString, Length, Matches, MaxLength, Min } from 'class-validator';
import { SCHOOL_NAME_MESSAGE, SCHOOL_NAME_PATTERN } from '../../../common/utils/format-name';
import { normalizeEmail } from '../../../common/utils/normalize-email';
import { schoolName } from './clean-text';

/** Cuerpo de `POST /tenants`: alta de un colegio por el superadmin. */
export class CreateTenantDto implements CreateTenantRequest {
  @ApiProperty({ example: 'IED Simón Bolívar', minLength: 3, maxLength: 150 })
  @Transform(schoolName)
  @IsString()
  @Length(3, 150, { message: 'El nombre debe tener entre 3 y 150 caracteres.' })
  @Matches(SCHOOL_NAME_PATTERN, { message: SCHOOL_NAME_MESSAGE })
  name!: string;

  @ApiProperty({ example: '108001000001', description: 'Código DANE: 12 dígitos.' })
  @IsString()
  @Matches(/^\d{12}$/, { message: 'El código DANE debe tener exactamente 12 dígitos.' })
  daneCode!: string;

  @ApiProperty({ example: 1, description: 'Id del barrio (catálogo de GET /catalogs).' })
  @IsInt({ message: 'El barrio no es válido.' })
  @Min(1, { message: 'El barrio no es válido.' })
  neighborhoodId!: number;

  @ApiProperty({ format: 'email', example: 'rectoria@colegio.edu.co' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeEmail(value) : value,
  )
  @IsEmail({}, { message: 'El correo del administrador no es válido.' })
  @MaxLength(254)
  adminEmail!: string;
}
