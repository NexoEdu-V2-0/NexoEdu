import { ApiProperty } from '@nestjs/swagger';
import { OccupationStatus, StudentStatus, type StudentDetail } from '@nexoedu/shared';

/** Contrato del detalle de un estudiante en Swagger. */
export class StudentDetailDto implements StudentDetail {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  firstNames!: string;

  @ApiProperty()
  lastNames!: string;

  @ApiProperty({ example: '9' })
  gradeCode!: string;

  @ApiProperty({ enum: StudentStatus })
  status!: StudentDetail['status'];

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  withdrawnAt!: string | null;

  @ApiProperty()
  documentTypeCode!: string;

  @ApiProperty()
  documentNumber!: string;

  @ApiProperty({ format: 'date' })
  birthDate!: string;

  @ApiProperty()
  genderCode!: string;

  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty({ description: 'La cuenta aún no se activa; solo así se puede corregir el correo.' })
  pendingActivation!: boolean;

  @ApiProperty({ type: String, nullable: true })
  phone!: string | null;

  @ApiProperty({ type: String, nullable: true })
  address!: string | null;

  @ApiProperty()
  localityId!: number;

  @ApiProperty()
  neighborhoodId!: number;

  @ApiProperty({ type: String, nullable: true })
  groupName!: string | null;

  @ApiProperty()
  readyToGraduate!: boolean;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  graduatedAt!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  dataUpdatedAt!: string | null;

  @ApiProperty({ enum: ['GREEN', 'YELLOW', 'RED'] })
  freshness!: StudentDetail['freshness'];

  @ApiProperty({ enum: OccupationStatus, nullable: true })
  occupationStatus!: StudentDetail['occupationStatus'];

  @ApiProperty({ type: String, nullable: true, description: 'Dónde estudia.' })
  studyPlace!: string | null;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  studySince!: string | null;

  @ApiProperty({ type: String, nullable: true, description: 'Dónde trabaja.' })
  workPlace!: string | null;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  workSince!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    deprecated: true,
    description: 'Obsoleto: lo de estudio y, si no hay, lo de trabajo.',
  })
  occupationPlace!: string | null;

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    deprecated: true,
    description: 'Obsoleto: se calcula igual que occupationPlace.',
  })
  occupationSince!: string | null;
}
