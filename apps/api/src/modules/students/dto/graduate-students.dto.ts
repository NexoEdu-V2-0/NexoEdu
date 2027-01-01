import { ApiProperty } from '@nestjs/swagger';
import {
  GraduateSkipReason,
  MAX_GRADUATE_BATCH,
  type GraduateSkippedStudent,
  type GraduateStudentsRequest,
  type GraduateStudentsResponse,
} from '@nexoedu/shared';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsUUID } from 'class-validator';

// El mismo uuid en mayúsculas y en minúsculas es el mismo estudiante: cuenta como repetido.
const ignoreCase = (id: unknown) => (typeof id === 'string' ? id.toLowerCase() : id);

/** Cuerpo de `POST /students/graduate` (HU-34). */
export class GraduateStudentsDto implements GraduateStudentsRequest {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    minItems: 1,
    maxItems: MAX_GRADUATE_BATCH,
    uniqueItems: true,
  })
  @IsArray({ message: 'Envía la lista de estudiantes.' })
  @ArrayMinSize(1, { message: 'Elige al menos un estudiante.' })
  @ArrayMaxSize(MAX_GRADUATE_BATCH, {
    message: `Puedes graduar máximo ${MAX_GRADUATE_BATCH} estudiantes a la vez.`,
  })
  @ArrayUnique(ignoreCase, { message: 'Hay estudiantes repetidos en la lista.' })
  @IsUUID('all', { each: true, message: 'Cada identificador de estudiante debe ser un UUID.' })
  studentIds!: string[];
}

/** Estudiante saltado, en Swagger. */
export class GraduateSkippedStudentDto implements GraduateSkippedStudent {
  @ApiProperty({ format: 'uuid' })
  studentId!: string;

  @ApiProperty({ enum: GraduateSkipReason, enumName: 'GraduateSkipReason' })
  reason!: GraduateSkippedStudent['reason'];
}

/** Resultado de la graduación, en Swagger. */
export class GraduateStudentsResponseDto implements GraduateStudentsResponse {
  @ApiProperty({ example: 25 })
  graduated!: number;

  @ApiProperty({ type: [GraduateSkippedStudentDto] })
  skipped!: GraduateSkippedStudentDto[];
}
