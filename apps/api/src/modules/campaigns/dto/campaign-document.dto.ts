import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CAMPAIGN_DOCUMENT_NAME_MAX_LENGTH,
  CAMPAIGN_DOCUMENT_TEXT_MAX_LENGTH,
  CampaignDocumentStatus,
  type CampaignDocument,
  type CampaignDocumentFilter,
  type CampaignDocumentInput,
  type CampaignDocumentQuery,
  type CampaignDocumentReview,
  type CampaignDocumentSubmission,
  type MyCampaignDocument,
  type PageResult,
  type ReviewCampaignDocumentRequest,
} from '@nexoedu/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const FILTERS = ['PENDING', ...Object.values(CampaignDocumentStatus)];

/** Datos del documento. Llegan en multipart junto al PDF, así que todo viene como texto. */
export class CampaignDocumentInputDto implements CampaignDocumentInput {
  @ApiProperty({ maxLength: CAMPAIGN_DOCUMENT_NAME_MAX_LENGTH })
  @Transform(trim)
  @IsString({ message: 'El nombre debe ser un texto.' })
  @IsNotEmpty({ message: 'Escribe el nombre del documento.' })
  @MaxLength(CAMPAIGN_DOCUMENT_NAME_MAX_LENGTH, {
    message: 'El nombre admite hasta 80 caracteres.',
  })
  name!: string;

  @ApiPropertyOptional({ maxLength: CAMPAIGN_DOCUMENT_TEXT_MAX_LENGTH })
  @Transform(trim)
  @IsString({ message: 'Las instrucciones deben ser un texto.' })
  @MaxLength(CAMPAIGN_DOCUMENT_TEXT_MAX_LENGTH, {
    message: 'Las instrucciones admiten hasta 500 caracteres.',
  })
  instructions: string = '';

  @ApiProperty({ type: Boolean })
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean({ message: 'Debe ser verdadero o falso.' })
  mustReturn!: boolean;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  // Un formulario multipart no puede mandar null: vacío significa "sin fecha".
  @Transform(({ value }: { value: unknown }) => (value === '' ? null : value))
  @ValidateIf((_, value) => value !== null)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Usa el formato AAAA-MM-DD.' })
  @IsDateString({ strict: true }, { message: 'La fecha no es válida.' })
  dueDate: string | null = null;

  @ApiPropertyOptional({ type: 'string', format: 'binary', description: 'PDF de hasta 5 MB.' })
  @IsOptional()
  file?: unknown;
}

/** Documento en las respuestas. */
export class CampaignDocumentDto implements CampaignDocument {
  @ApiProperty() name!: string;
  @ApiProperty() instructions!: string;
  @ApiProperty() mustReturn!: boolean;
  @ApiProperty({ type: String, format: 'date', nullable: true }) dueDate!: string | null;
}

const statusProperty = { enum: Object.values(CampaignDocumentStatus), nullable: true } as const;

/** Documento como lo ve el estudiante inscrito. */
export class MyCampaignDocumentDto extends CampaignDocumentDto implements MyCampaignDocument {
  @ApiProperty(statusProperty) status!: CampaignDocumentStatus | null;
  @ApiProperty({ type: String, nullable: true }) returnReason!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) submittedAt!: string | null;
  @ApiProperty() canSubmit!: boolean;
  @ApiProperty() hasFile!: boolean;
}

/** Filtro y página de la revisión. */
export class CampaignDocumentQueryDto implements CampaignDocumentQuery {
  @ApiPropertyOptional({ enum: FILTERS })
  @IsOptional()
  @IsIn(FILTERS, { message: 'El estado no es válido.' })
  status?: CampaignDocumentFilter;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @Type(() => Number)
  @IsInt({ message: 'Debe ser un número entero.' })
  @Min(1, { message: 'Debe ser mayor o igual a 1.' })
  page: number = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @Type(() => Number)
  @IsInt({ message: 'Debe ser un número entero.' })
  @Min(1, { message: 'Debe ser mayor o igual a 1.' })
  @Max(100, { message: 'El máximo es 100.' })
  pageSize: number = 20;
}

/** Estudiante inscrito y lo que devolvió. */
export class CampaignDocumentSubmissionDto implements CampaignDocumentSubmission {
  @ApiProperty({ format: 'uuid' }) studentId!: string;
  @ApiProperty() firstNames!: string;
  @ApiProperty() lastNames!: string;
  @ApiProperty() gradeCode!: string;
  @ApiProperty({ type: String, nullable: true }) groupName!: string | null;
  @ApiProperty(statusProperty) status!: CampaignDocumentStatus | null;
  @ApiProperty({ type: String, nullable: true }) returnReason!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) submittedAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) reviewedAt!: string | null;
  @ApiProperty({ enum: ['PDF', 'IMAGE'], nullable: true }) fileKind!: 'PDF' | 'IMAGE' | null;
}

class SubmissionPageDto implements PageResult<CampaignDocumentSubmission> {
  @ApiProperty({ type: [CampaignDocumentSubmissionDto] }) items!: CampaignDocumentSubmissionDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}

/** Cifras y página de la revisión. */
export class CampaignDocumentReviewDto implements CampaignDocumentReview {
  @ApiProperty() pending!: number;
  @ApiProperty() inReview!: number;
  @ApiProperty() approved!: number;
  @ApiProperty() returned!: number;
  @ApiProperty({ type: SubmissionPageDto }) students!: SubmissionPageDto;
}

/** Respuesta de la institución a un documento. */
export class ReviewCampaignDocumentDto implements ReviewCampaignDocumentRequest {
  @ApiProperty({ enum: ['APPROVED', 'RETURNED'] })
  @IsIn(['APPROVED', 'RETURNED'], { message: 'Solo se puede aprobar o devolver.' })
  status!: 'APPROVED' | 'RETURNED';

  @ApiPropertyOptional({ maxLength: CAMPAIGN_DOCUMENT_TEXT_MAX_LENGTH })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'El motivo debe ser un texto.' })
  @MaxLength(CAMPAIGN_DOCUMENT_TEXT_MAX_LENGTH, {
    message: 'El motivo admite hasta 500 caracteres.',
  })
  reason?: string;
}
