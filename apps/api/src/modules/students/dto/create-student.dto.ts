import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { CreateStudentRequest } from '@nexoedu/shared';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import {
  formatPersonName,
  PERSON_NAME_MESSAGE,
  PERSON_NAME_PATTERN,
} from '../../../common/utils/format-name';
import { normalizeEmail } from '../../../common/utils/normalize-email';

function trimText({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function personName({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? formatPersonName(value) : value;
}

/** Formulario de alta individual de un estudiante. */
export class CreateStudentDto implements CreateStudentRequest {
  @ApiProperty()
  @IsString({ message: 'El tipo de documento debe ser texto.' })
  documentTypeCode!: string;

  @ApiProperty()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/[.\s]/g, '').toUpperCase() : value,
  )
  @Matches(/^[A-Z0-9]+$/, { message: 'El documento debe contener solo letras y números.' })
  documentNumber!: string;

  @ApiProperty()
  @Transform(personName)
  @IsString({ message: 'Los nombres deben ser texto.' })
  @IsNotEmpty({ message: 'Escribe los nombres del estudiante.' })
  @Matches(PERSON_NAME_PATTERN, { message: `Los nombres ${PERSON_NAME_MESSAGE}` })
  firstNames!: string;

  @ApiProperty()
  @Transform(personName)
  @IsString({ message: 'Los apellidos deben ser texto.' })
  @IsNotEmpty({ message: 'Escribe los apellidos del estudiante.' })
  @Matches(PERSON_NAME_PATTERN, { message: `Los apellidos ${PERSON_NAME_MESSAGE}` })
  lastNames!: string;

  @ApiProperty({ format: 'date' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Usa el formato AAAA-MM-DD.' })
  @IsDateString({ strict: true }, { message: 'La fecha de nacimiento no es válida.' })
  birthDate!: string;

  @ApiProperty()
  @IsString({ message: 'El código de género debe ser texto.' })
  genderCode!: string;

  @ApiProperty({ format: 'email' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeEmail(value) : value,
  )
  @IsEmail({}, { message: 'Escribe un correo válido para enviar la invitación.' })
  @MaxLength(254, { message: 'El correo debe tener como máximo 254 caracteres.' })
  email!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(trimText)
  @IsString({ message: 'El teléfono debe ser texto.' })
  phone?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(trimText)
  @IsString({ message: 'La dirección debe ser texto.' })
  address?: string | null;

  @ApiProperty()
  @IsInt({ message: 'El id de la localidad debe ser un número entero.' })
  localityId!: number;

  @ApiProperty()
  @IsInt({ message: 'El id del barrio debe ser un número entero.' })
  neighborhoodId!: number;

  @ApiProperty()
  @IsString({ message: 'El código de grado debe ser texto.' })
  gradeCode!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(trimText)
  @IsString({ message: 'El grupo debe ser texto.' })
  groupName?: string | null;

  @ApiPropertyOptional({ default: false })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean({ message: 'El campo por graduarse debe ser verdadero o falso.' })
  readyToGraduate?: boolean;
}
