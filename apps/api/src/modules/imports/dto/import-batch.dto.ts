import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ImportFailureReason,
  ImportRowErrorCode,
  ImportStatus,
  type ImportBatchDetail,
  type ImportBatchSummary,
  type ImportInvitationsForecast,
  type ImportRowError,
  type PageResult,
  type RetryImportInvitationsResponse,
} from '@nexoedu/shared';

/** Cuerpo `multipart/form-data` de `POST /imports`. */
export class UploadImportDto {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    description: 'Archivo .xlsx o .csv de la plantilla.',
  })
  file!: unknown;
}

/** Error de una fila publicado en Swagger. */
export class ImportRowErrorDto implements ImportRowError {
  @ApiProperty({ description: 'Fila del archivo (el encabezado es la 1).', example: 2 })
  rowNumber!: number;

  @ApiProperty({ type: String, nullable: true, example: 'numero_documento' })
  column!: string | null;

  @ApiProperty({ enum: Object.values(ImportRowErrorCode), enumName: 'ImportRowErrorCode' })
  code!: ImportRowErrorCode;

  @ApiProperty({ description: 'Explicación en español.' })
  message!: string;
}

/** Resumen de un lote publicado en Swagger. */
export class ImportBatchSummaryDto implements ImportBatchSummary {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  fileName!: string;

  @ApiProperty({ enum: Object.values(ImportStatus), enumName: 'ImportStatus' })
  status!: ImportStatus;

  @ApiProperty()
  totalRows!: number;

  @ApiProperty()
  errorCount!: number;

  @ApiProperty({ description: 'Filas que crearían estudiantes (0 si el lote es INVALID).' })
  newCount!: number;

  @ApiProperty({ description: 'Filas que actualizarían estudiantes que ya existen.' })
  updateCount!: number;

  @ApiProperty()
  importedCount!: number;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description:
      'Filas de estudiantes que ya existían y no cambiaron nada (null si el lote no se confirmó).',
  })
  unchangedCount?: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Invitaciones que todavía no salen (null si el lote no creó estudiantes).',
  })
  invitationsPending!: number | null;

  @ApiProperty({ format: 'uuid' })
  uploadedByUserId!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  finishedAt!: string | null;

  @ApiPropertyOptional({ description: 'Correo de quien subió el archivo.' })
  uploadedByEmail?: string;

  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Fin de la revisión (null mientras se valida).',
  })
  validatedAt?: string | null;

  @ApiPropertyOptional({ description: 'Avance de 0 a 100 al validar o importar.' })
  progress?: number;

  @ApiPropertyOptional({
    enum: Object.values(ImportFailureReason),
    enumName: 'ImportFailureReason',
    nullable: true,
    description: 'Por qué falló el lote; solo con FAILED.',
  })
  failureReason?: ImportFailureReason | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description:
      'Invitaciones que el proveedor de correo aceptó (null si el lote no creó estudiantes).',
  })
  invitationsSent?: number | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'Invitaciones del lote, sin contar las que ya no hacían falta.',
  })
  invitationsTotal?: number | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'Invitaciones que agotaron los reintentos.',
  })
  invitationsFailed?: number | null;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  invitationsSentAt?: string | null;
}

/** Respuesta del reintento de invitaciones publicada en Swagger. */
export class RetryImportInvitationsDto implements RetryImportInvitationsResponse {
  @ApiProperty({ description: 'Cuántas invitaciones se volvieron a encolar.' })
  requeued!: number;
}

/** Pronóstico de invitaciones publicado en Swagger. */
export class ImportInvitationsForecastDto implements ImportInvitationsForecast {
  @ApiProperty({ description: 'Las que salen hoy.' })
  today!: number;

  @ApiProperty({ description: 'Las que quedan para otro día por el límite diario de correos.' })
  later!: number;
}

/** Detalle de un lote publicado en Swagger. */
export class ImportBatchDetailDto extends ImportBatchSummaryDto implements ImportBatchDetail {
  @ApiProperty({ type: [ImportRowErrorDto] })
  errors!: ImportRowErrorDto[];

  @ApiPropertyOptional({
    type: ImportInvitationsForecastDto,
    nullable: true,
    description: 'Solo con el lote VALID: cuántas invitaciones saldrían hoy al confirmar.',
  })
  invitationsForecast?: ImportInvitationsForecastDto | null;

  @ApiPropertyOptional({
    description:
      'El lote se está procesando pero su trabajo se perdió de la cola: se puede reintentar.',
  })
  stalled?: boolean;
}

/** Página del historial publicada en Swagger. */
export class ImportBatchPageDto implements PageResult<ImportBatchSummary> {
  @ApiProperty({ type: [ImportBatchSummaryDto] })
  items!: ImportBatchSummaryDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;
}
