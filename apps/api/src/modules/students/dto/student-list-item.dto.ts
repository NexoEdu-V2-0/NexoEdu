import { ApiProperty } from '@nestjs/swagger';
import { StudentStatus, type PageResult, type StudentListItem } from '@nexoedu/shared';

/** Fila de la lista de estudiantes en Swagger. */
export class StudentListItemDto implements StudentListItem {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  documentTypeCode!: string;

  @ApiProperty()
  documentNumber!: string;

  @ApiProperty()
  firstNames!: string;

  @ApiProperty()
  lastNames!: string;

  @ApiProperty({ example: '9' })
  gradeCode!: string;

  @ApiProperty({ type: String, nullable: true })
  groupName!: string | null;

  @ApiProperty({ enum: StudentStatus, enumName: 'StudentStatus' })
  status!: StudentListItem['status'];

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  dataUpdatedAt!: string | null;

  @ApiProperty({ enum: ['GREEN', 'YELLOW', 'RED'], enumName: 'FreshnessLight' })
  freshness!: StudentListItem['freshness'];

  @ApiProperty({ description: 'La cuenta aún no se activa.' })
  pendingActivation!: boolean;
}

/** Página de estudiantes publicada en Swagger. */
export class StudentPageDto implements PageResult<StudentListItem> {
  @ApiProperty({ type: [StudentListItemDto] })
  items!: StudentListItemDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;
}
