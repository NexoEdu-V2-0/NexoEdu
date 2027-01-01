import { ApiPropertyOptional } from '@nestjs/swagger';
import { StudentStatus, type UpdateStudentAcademicRequest } from '@nexoedu/shared';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, ValidateIf } from 'class-validator';

function trimText({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

// IsOptional también deja pasar null, y estos campos no se pueden borrar:
// validamos siempre que llegue algo, para que un null responda 400.
const isPresent = (_: object, value: unknown) => value !== undefined;

/**
 * Cambios académicos de `PATCH /students/:id` (HU-29). A propósito no tiene campo
 * de colegio: si alguien lo manda, `forbidNonWhitelisted` responde 400.
 */
export class UpdateStudentAcademicDto implements UpdateStudentAcademicRequest {
  @ApiPropertyOptional({ example: '10' })
  @ValidateIf(isPresent)
  @IsString({ message: 'El código de grado debe ser texto.' })
  gradeCode?: string;

  @ApiPropertyOptional({
    enum: StudentStatus,
    enumName: 'StudentStatus',
    description: 'Solo ACTIVE ↔ INACTIVE.',
  })
  @ValidateIf(isPresent)
  @IsIn(Object.values(StudentStatus), { message: 'El estado no es válido.' })
  status?: StudentStatus;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'null borra el grupo.' })
  @IsOptional()
  @Transform(trimText)
  @IsString({ message: 'El grupo debe ser texto.' })
  groupName?: string | null;

  @ApiPropertyOptional({ description: 'Solo en grado 11.' })
  @ValidateIf(isPresent)
  @IsBoolean({ message: 'La marca de graduación debe ser verdadero o falso.' })
  readyToGraduate?: boolean;
}
