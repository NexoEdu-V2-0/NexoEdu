import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OccupationStatus, type OccupationRequest } from '@nexoedu/shared';
import { Transform } from 'class-transformer';
import { IsDateString, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

function trimText({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

/**
 * Cuerpo de `PUT /me/student/occupation` (HU-35). Aquí solo va el formato; que
 * `NEITHER` no lleve datos y que la fecha no sea futura está en `occupation.rules.ts`.
 */
export class OccupationDto implements OccupationRequest {
  @ApiProperty({ enum: Object.values(OccupationStatus) })
  @IsIn(Object.values(OccupationStatus), { message: 'La ocupación no es válida.' })
  status!: OccupationStatus;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 150 })
  @IsOptional()
  @Transform(trimText)
  @IsString({ message: 'El lugar debe ser texto.' })
  @MaxLength(150, { message: 'El lugar debe tener como máximo 150 caracteres.' })
  place?: string | null;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Usa el formato AAAA-MM-DD.' })
  @IsDateString({ strict: true }, { message: 'La fecha no es válida.' })
  since?: string | null;
}
