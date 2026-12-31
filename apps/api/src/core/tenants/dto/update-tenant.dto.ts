import { ApiPropertyOptional } from '@nestjs/swagger';
import type { UpdateTenantRequest } from '@nexoedu/shared';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  PERSON_NAME_PATTERN,
  PRINCIPAL_NAME_MESSAGE,
  SCHOOL_NAME_MESSAGE,
  SCHOOL_NAME_PATTERN,
} from '../../../common/utils/format-name';
import { normalizeEmail } from '../../../common/utils/normalize-email';
import { cleanText, principalName, schoolName } from './clean-text';

// IsOptional también deja pasar null, y el nombre y el barrio no se pueden
// borrar: se validan siempre que lleguen, para que un null responda 400.
const isPresent = (_: object, value: unknown) => value !== undefined;

/**
 * Cuerpo de `PATCH /tenants/:id` (HU-25). A propósito no tiene `daneCode`,
 * `slug`, `status` ni coordenadas: si alguien los manda,
 * `forbidNonWhitelisted` responde 400.
 */
export class UpdateTenantDto implements UpdateTenantRequest {
  @ApiPropertyOptional({ example: 'IED Simón Bolívar', minLength: 3, maxLength: 150 })
  @ValidateIf(isPresent)
  @Transform(schoolName)
  @IsString()
  @Length(3, 150, { message: 'El nombre debe tener entre 3 y 150 caracteres.' })
  @Matches(SCHOOL_NAME_PATTERN, { message: SCHOOL_NAME_MESSAGE })
  name?: string;

  @ApiPropertyOptional({ example: 1, description: 'Id del barrio (catálogo de GET /catalogs).' })
  @ValidateIf(isPresent)
  @IsInt({ message: 'El barrio no es válido.' })
  @Min(1, { message: 'El barrio no es válido.' })
  neighborhoodId?: number;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'Ana María Pérez',
    description: 'Nombre del rector o rectora. null lo borra.',
  })
  @IsOptional()
  @Transform(principalName)
  @IsString({ message: 'El nombre del rector(a) debe ser texto.' })
  @Length(3, 150, { message: 'El nombre del rector(a) debe tener entre 3 y 150 caracteres.' })
  @Matches(PERSON_NAME_PATTERN, { message: PRINCIPAL_NAME_MESSAGE })
  principalName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'null borra la dirección.' })
  @IsOptional()
  @Transform(cleanText)
  @IsString({ message: 'La dirección debe ser texto.' })
  @Length(3, 200, { message: 'La dirección debe tener entre 3 y 200 caracteres.' })
  address?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '605 339 9999',
    description: 'null borra el teléfono.',
  })
  @IsOptional()
  @Transform(cleanText)
  @Matches(/^[0-9 ()+-]{7,20}$/, {
    message:
      'El teléfono debe tener entre 7 y 20 caracteres: números, espacios, +, - o paréntesis.',
  })
  phone?: string | null;

  @ApiPropertyOptional({
    type: String,
    format: 'email',
    nullable: true,
    description: 'Correo de contacto de la institución. null lo borra.',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeEmail(value) : value,
  )
  @IsEmail({}, { message: 'El correo de la institución no es válido.' })
  @MaxLength(254)
  email?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'https://colegio.edu.co',
    description: 'Con http:// o https://. null lo borra.',
  })
  @IsOptional()
  @Transform(cleanText)
  // Se exige el protocolo para que la web pueda usarlo como enlace sin que se
  // cuele un `javascript:` ni quede como ruta relativa.
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'El sitio web debe ser una dirección que empiece por http:// o https://.' },
  )
  @MaxLength(200)
  website?: string | null;
}
