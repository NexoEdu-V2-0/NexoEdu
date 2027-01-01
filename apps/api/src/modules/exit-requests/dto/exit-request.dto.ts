import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  EXIT_REQUEST_TEXT_MAX_LENGTH,
  ExitRequestedBy,
  ExitRequestKind,
  ExitRequestStatus,
  type CreateExitRequest,
  type ExitRequestItem,
  type ExitRequestStudent,
  type ListExitRequestsQuery,
  type MyExitRequestItem,
  type MyExitRequestsResponse,
  type PageResult,
  type RejectExitRequest,
  type WithdrawStudentRequest,
} from '@nexoedu/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { GuardianDto } from '../../consents/dto/consent.dto';

function trimText({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

const TOO_LONG = `Escribe máximo ${EXIT_REQUEST_TEXT_MAX_LENGTH} caracteres.`;

/** Trámite y motivo: lo que comparten la solicitud y el retiro directo. */
export class WithdrawStudentDto implements WithdrawStudentRequest {
  @ApiProperty({ enum: ExitRequestKind, enumName: 'ExitRequestKind' })
  @IsEnum(ExitRequestKind, { message: 'Elige traslado o retiro.' })
  kind!: ExitRequestKind;

  @ApiProperty({ maxLength: EXIT_REQUEST_TEXT_MAX_LENGTH })
  @Transform(trimText)
  @IsString({ message: 'El motivo debe ser texto.' })
  @IsNotEmpty({ message: 'Escribe el motivo.' })
  @MaxLength(EXIT_REQUEST_TEXT_MAX_LENGTH, { message: TOO_LONG })
  reason!: string;
}

/** Solicitud que envía el estudiante, con su acudiente si es menor. */
export class CreateExitRequestDto extends WithdrawStudentDto implements CreateExitRequest {
  @ApiPropertyOptional({ type: GuardianDto })
  @ValidateIf((_: unknown, value: unknown) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => GuardianDto)
  guardian?: GuardianDto;
}

/** Respuesta del colegio cuando no acepta la solicitud. */
export class RejectExitRequestDto implements RejectExitRequest {
  @ApiProperty({ maxLength: EXIT_REQUEST_TEXT_MAX_LENGTH })
  @Transform(trimText)
  @IsString({ message: 'La respuesta debe ser texto.' })
  @IsNotEmpty({ message: 'Escribe por qué no se acepta.' })
  @MaxLength(EXIT_REQUEST_TEXT_MAX_LENGTH, { message: TOO_LONG })
  note!: string;
}

/** Paginación y filtro de las solicitudes del colegio. */
export class ListExitRequestsQueryDto implements ListExitRequestsQuery {
  @ApiPropertyOptional({ default: 1, minimum: 1, description: 'Número de página, desde 1.' })
  @Type(() => Number)
  @IsInt({ message: 'La página debe ser un número entero.' })
  @Min(1, { message: 'La página empieza en 1.' })
  page = 1;

  @ApiPropertyOptional({
    default: 20,
    minimum: 1,
    maximum: 100,
    description: 'Cantidad de elementos por página.',
  })
  @Type(() => Number)
  @IsInt({ message: 'El tamaño debe ser un número entero.' })
  @Min(1, { message: 'Pide al menos una solicitud por página.' })
  @Max(100, { message: 'Se pueden pedir hasta 100 solicitudes por página.' })
  pageSize = 20;

  @ApiPropertyOptional({
    enum: ExitRequestStatus,
    enumName: 'ExitRequestStatus',
    description: 'Solo las solicitudes en este estado.',
  })
  @IsOptional()
  @IsEnum(ExitRequestStatus, { message: 'El estado no es válido.' })
  status?: ExitRequestStatus;
}

/** Una solicitud como la ve el estudiante. */
export class MyExitRequestItemDto implements MyExitRequestItem {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ExitRequestKind, enumName: 'ExitRequestKind' }) kind!: ExitRequestKind;
  @ApiProperty({ enum: ExitRequestStatus, enumName: 'ExitRequestStatus' })
  status!: ExitRequestStatus;
  @ApiProperty() reason!: string;
  @ApiProperty({ type: String, nullable: true }) decisionNote!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) closedAt!: string | null;
}

/** Contenido de "Mis trámites". */
export class MyExitRequestsResponseDto implements MyExitRequestsResponse {
  @ApiProperty() canRequest!: boolean;
  @ApiProperty() requiresGuardian!: boolean;
  @ApiProperty({ type: [MyExitRequestItemDto] }) items!: MyExitRequestItemDto[];
}

/** Estudiante que hizo la solicitud. */
export class ExitRequestStudentDto implements ExitRequestStudent {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() firstNames!: string;
  @ApiProperty() lastNames!: string;
  @ApiProperty() documentTypeCode!: string;
  @ApiProperty() documentNumber!: string;
  @ApiProperty() gradeCode!: string;
  @ApiProperty({ type: String, nullable: true }) groupName!: string | null;
}

/** Una solicitud como la ve el colegio. */
export class ExitRequestItemDto extends MyExitRequestItemDto implements ExitRequestItem {
  @ApiProperty({ enum: ExitRequestedBy, enumName: 'ExitRequestedBy' })
  requestedBy!: ExitRequestedBy;
  @ApiProperty({ type: ExitRequestStudentDto }) student!: ExitRequestStudentDto;
  @ApiProperty({ type: GuardianDto, nullable: true }) guardian!: GuardianDto | null;
}

/** Página de solicitudes del colegio. */
export class ExitRequestPageDto implements PageResult<ExitRequestItem> {
  @ApiProperty({ type: [ExitRequestItemDto] }) items!: ExitRequestItemDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}
