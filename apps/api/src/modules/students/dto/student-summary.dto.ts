import { ApiProperty } from '@nestjs/swagger';
import type { PageResult } from '@nexoedu/shared';
import type { StudentSummary } from '../students.types';

/** Estudiante publicado en Swagger. */
export class StudentSummaryDto implements StudentSummary {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  firstNames!: string;

  @ApiProperty()
  lastNames!: string;

  @ApiProperty({ example: '9' })
  gradeCode!: string;

  @ApiProperty({ enum: ['ACTIVE', 'ALUMNI', 'INACTIVE'] })
  status!: StudentSummary['status'];
}

/** Página de estudiantes publicada en Swagger. */
export class StudentPageDto implements PageResult<StudentSummary> {
  @ApiProperty({ type: [StudentSummaryDto] })
  items!: StudentSummaryDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;
}
