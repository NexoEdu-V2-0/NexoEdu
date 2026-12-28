import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OccupationStatus, type OccupationRequest } from '@nexoedu/shared';
import { Transform } from 'class-transformer';
import { IsDateString, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

function trimText({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

/**
 * Cuerpo de `PUT /me/student/occupation` (HU-35). Aquí solo va el formato; cada
 * estado solo lleve su pareja y que las fechas no sean futuras está en `occupation.rules.ts`.
 */
export class OccupationDto implements OccupationRequest {
  @ApiProperty({ enum: Object.values(OccupationStatus) })
  @IsIn(Object.values(OccupationStatus), { message: 'La ocupación no es válida.' })
  status!: OccupationStatus;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 150,
    description: 'Dónde estudia. Solo con STUDYING o BOTH.',
  })
  @IsOptional()
  @Transform(trimText)
  @IsString({ message: 'El lugar debe ser texto.' })
  @MaxLength(150, { message: 'El lugar debe tener como máximo 150 caracteres.' })
  studyPlace?: string | null;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Desde cuándo estudia; no puede ser futura.',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Usa el formato AAAA-MM-DD.' })
  @IsDateString({ strict: true }, { message: 'La fecha no es válida.' })
  studySince?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 150,
    description: 'Dónde trabaja. Solo con WORKING o BOTH.',
  })
  @IsOptional()
  @Transform(trimText)
  @IsString({ message: 'El lugar debe ser texto.' })
  @MaxLength(150, { message: 'El lugar debe tener como máximo 150 caracteres.' })
  workPlace?: string | null;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Desde cuándo trabaja; no puede ser futura.',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Usa el formato AAAA-MM-DD.' })
  @IsDateString({ strict: true }, { message: 'La fecha no es válida.' })
  workSince?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 150,
    description: 'Obsoleto: usa studyPlace y workPlace.',
    deprecated: true,
  })
  @IsOptional()
  @Transform(trimText)
  @IsString({ message: 'El lugar debe ser texto.' })
  @MaxLength(150, { message: 'El lugar debe tener como máximo 150 caracteres.' })
  place?: string | null;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Obsoleto: usa studySince y workSince.',
    deprecated: true,
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Usa el formato AAAA-MM-DD.' })
  @IsDateString({ strict: true }, { message: 'La fecha no es válida.' })
  since?: string | null;
}
