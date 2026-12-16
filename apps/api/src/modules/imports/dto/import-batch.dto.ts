import { ApiProperty } from '@nestjs/swagger';
import {
  ImportRowErrorCode,
  ImportStatus,
  type ImportBatchDetail,
  type ImportBatchSummary,
  type ImportRowError,
  type PageResult,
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

  @ApiProperty({ enum: Object.values(ImportRowErrorCode) })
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

  @ApiProperty({ enum: Object.values(ImportStatus) })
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

  @ApiProperty({ type: Number, nullable: true })
  invitationsPending!: number | null;

  @ApiProperty({ format: 'uuid' })
  uploadedByUserId!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  finishedAt!: string | null;
}

/** Detalle de un lote publicado en Swagger. */
export class ImportBatchDetailDto extends ImportBatchSummaryDto implements ImportBatchDetail {
  @ApiProperty({ type: [ImportRowErrorDto] })
  errors!: ImportRowErrorDto[];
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
