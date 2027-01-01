import { ApiProperty, ApiPropertyOptional, PickType } from '@nestjs/swagger';
import {
  EnrollmentStatus,
  FollowUpState,
  type CampaignFollowUp,
  type CampaignFollowUpQuery,
  type CampaignFollowUpStudent,
  type PageResult,
} from '@nexoedu/shared';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';

const STATES = Object.values(FollowUpState);
const present = (_: object, value: unknown) => value !== undefined;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const integer = { message: 'Debe ser un número entero.' };

/** Página, búsqueda por nombre y estado del seguimiento. */
export class CampaignFollowUpQueryDto implements CampaignFollowUpQuery {
  @ApiPropertyOptional({ default: 1, minimum: 1, description: 'Número de página, desde 1.' })
  @Type(() => Number)
  @IsInt(integer)
  @Min(1, { message: 'Debe ser mayor o igual a uno.' })
  page = 1;

  @ApiPropertyOptional({
    default: 20,
    minimum: 1,
    maximum: 100,
    description: 'Cantidad de elementos por página.',
  })
  @Type(() => Number)
  @IsInt(integer)
  @Min(1, { message: 'Debe ser mayor o igual a uno.' })
  @Max(100, { message: 'Se pueden pedir hasta 100 estudiantes por página.' })
  pageSize = 20;

  @ApiPropertyOptional({ maxLength: 100, description: 'Busca por nombres o apellidos.' })
  @ValidateIf(present)
  @Transform(trim)
  @IsString({ message: 'Debe ser un texto.' })
  @MaxLength(100, { message: 'La búsqueda admite hasta 100 caracteres.' })
  search?: string;

  @ApiPropertyOptional({
    enum: STATES,
    enumName: 'FollowUpState',
    description:
      'missing: les falta actualizar · enrolled: inscritos sin actualizar · updated: ya actualizaron.',
  })
  @ValidateIf(present)
  @IsIn(STATES, { message: 'El estado debe ser missing, enrolled o updated.' })
  state?: FollowUpState;
}

/** Filtros del Excel: los mismos del seguimiento, sin paginar. */
export class CampaignFollowUpExportQueryDto extends PickType(CampaignFollowUpQueryDto, [
  'search',
  'state',
]) {}

/** Un estudiante en la tabla de seguimiento. */
export class CampaignFollowUpStudentDto implements CampaignFollowUpStudent {
  @ApiProperty({ format: 'uuid' })
  studentId!: string;

  @ApiProperty()
  firstNames!: string;

  @ApiProperty()
  lastNames!: string;

  @ApiProperty({ example: '11' })
  gradeCode!: string;

  @ApiProperty({ type: String, nullable: true })
  groupName!: string | null;

  @ApiProperty({ type: String, nullable: true, description: 'Solo en campañas distritales.' })
  schoolName!: string | null;

  @ApiProperty({
    enum: Object.values(EnrollmentStatus),
    enumName: 'EnrollmentStatus',
    nullable: true,
  })
  enrollmentStatus!: EnrollmentStatus | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  enrolledAt!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  enrollmentUpdatedAt!: string | null;
}

/** Página de estudiantes del seguimiento. */
export class CampaignFollowUpPageDto implements PageResult<CampaignFollowUpStudent> {
  @ApiProperty({ type: [CampaignFollowUpStudentDto] })
  items!: CampaignFollowUpStudentDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;
}

/** Respuesta del seguimiento de una campaña. */
export class CampaignFollowUpDto implements CampaignFollowUp {
  @ApiProperty({ description: 'Estudiantes que hoy cumplen los criterios.' })
  eligible!: number;

  @ApiProperty({ description: 'Inscritos que todavía no actualizan.' })
  enrolled!: number;

  @ApiProperty()
  updated!: number;

  @ApiProperty({ description: 'eligible - updated.' })
  missing!: number;

  @ApiProperty({ example: 66.7 })
  percentUpdated!: number;

  @ApiProperty({ type: CampaignFollowUpPageDto })
  students!: CampaignFollowUpPageDto;
}
