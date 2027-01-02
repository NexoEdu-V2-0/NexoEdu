import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import {
  CAMPAIGN_FIELDS_TO_UPDATE,
  CampaignCategory,
  CampaignScope,
  CampaignStatus,
  MAX_CAMPAIGN_STAGES,
  StudentStatus,
  type CampaignFieldToUpdate,
  type CampaignInput,
  type CampaignListQuery,
  type CampaignPatch,
  type DistrictCampaignInput,
  type DistrictCampaignPatch,
  type EligibilityCriteria,
} from '@nexoedu/shared';
import { CampaignDocumentDto } from './campaign-document.dto';
import { CampaignStageDto, CampaignStageInputDto } from './campaign-stages.dto';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsObject,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const present = (_: object, value: unknown) => value !== undefined;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const CREATE_STATUSES = [CampaignStatus.DRAFT, CampaignStatus.ACTIVE];
const SORTS = ['createdAt', '-createdAt', 'startsAt', '-startsAt', 'title', '-title'];
const text = { message: 'Debe ser un texto.' };
const list = { message: 'Debe ser una lista.' };
const unique = { message: 'La lista no puede tener valores repetidos.' };
const integer = { message: 'Debe ser un número entero.' };
const category = { message: 'El tipo de campaña no es válido.' };
const utcDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

const smallIntId = {
  each: true,
  message: 'Cada identificador debe ser un entero entre 1 y 32767.',
};

/** Filtros opcionales de elegibilidad sobre los datos del estudiante. */
export class CampaignCriteriaDto implements EligibilityCriteria {
  @ApiPropertyOptional({ type: [String] })
  @ValidateIf(present)
  @IsArray(list)
  @ArrayUnique(unique)
  @Matches(/^(?:[0-9]|1[01])$/, { each: true, message: 'Cada grado debe estar entre 0 y 11.' })
  grades?: string[];

  @ApiPropertyOptional({ enum: StudentStatus, isArray: true })
  @ValidateIf(present)
  @IsArray(list)
  @ArrayUnique(unique)
  @IsIn(Object.values(StudentStatus), {
    each: true,
    message: 'El estado de estudiante no es válido.',
  })
  statuses?: StudentStatus[];

  // Los códigos salen de la tabla de géneros, así que el servicio revisa que existan.
  @ApiPropertyOptional({ type: [String], example: ['F'] })
  @ValidateIf(present)
  @IsArray(list)
  @ArrayUnique(unique)
  @IsString({ each: true, message: 'Cada género debe ser un texto.' })
  genderCodes?: string[];

  @ApiPropertyOptional({ type: [Number] })
  @ValidateIf(present)
  @IsArray(list)
  @ArrayUnique(unique)
  @IsInt(smallIntId)
  @Min(1, smallIntId)
  @Max(32767, smallIntId)
  localityIds?: number[];

  @ApiPropertyOptional({ type: [Number] })
  @ValidateIf(present)
  @IsArray(list)
  @ArrayUnique(unique)
  @IsInt(smallIntId)
  @Min(1, smallIntId)
  @Max(32767, smallIntId)
  neighborhoodIds?: number[];

  @ApiPropertyOptional({ minimum: 0, maximum: 32767 })
  @ValidateIf(present)
  @IsInt(integer)
  @Min(0, { message: 'La edad debe ser mayor o igual a cero.' })
  @Max(32767, { message: 'La edad supera el máximo admitido.' })
  minAge?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 32767 })
  @ValidateIf(present)
  @IsInt(integer)
  @Min(0, { message: 'La edad debe ser mayor o igual a cero.' })
  @Max(32767, { message: 'La edad supera el máximo admitido.' })
  maxAge?: number;

  @ApiPropertyOptional()
  @ValidateIf(present)
  @IsBoolean({ message: 'Debe ser verdadero o falso.' })
  readyToGraduate?: boolean;
}

/** Datos para crear una campaña institucional. */
export class CampaignInputDto implements CampaignInput {
  @ApiProperty()
  @Transform(trim)
  @IsString(text)
  @IsNotEmpty({ message: 'El título no puede estar vacío.' })
  title!: string;

  @ApiProperty({ maxLength: 2000 })
  @IsString(text)
  @MaxLength(2000, { message: 'La descripción admite hasta 2.000 caracteres.' })
  description!: string;

  @ApiPropertyOptional({ enum: CampaignCategory, default: CampaignCategory.DATA_UPDATE })
  @ValidateIf(present)
  @IsIn(Object.values(CampaignCategory), category)
  category?: CampaignCategory;

  @ApiProperty({ format: 'date-time' })
  @IsISO8601(
    { strict: true, strictSeparator: true },
    { message: 'Debe ser una fecha ISO 8601 válida.' },
  )
  @Matches(utcDateTime, { message: 'El inicio debe ser una fecha y hora ISO 8601 en UTC.' })
  startsAt!: string;

  @ApiProperty({ format: 'date-time' })
  @IsISO8601(
    { strict: true, strictSeparator: true },
    { message: 'Debe ser una fecha ISO 8601 válida.' },
  )
  @Matches(utcDateTime, { message: 'El cierre debe ser una fecha y hora ISO 8601 en UTC.' })
  endsAt!: string;

  @ApiProperty({ enum: CREATE_STATUSES })
  @IsIn(CREATE_STATUSES, { message: 'El estado inicial debe ser borrador o activo.' })
  status!: CampaignInput['status'];

  @ApiPropertyOptional({ type: CampaignCriteriaDto })
  @ValidateIf(present)
  @IsObject({ message: 'Los criterios deben enviarse como un objeto.' })
  @ValidateNested({ message: 'Los criterios no son válidos.' })
  @Type(() => CampaignCriteriaDto)
  criteria?: CampaignCriteriaDto;

  @ApiProperty({ enum: CAMPAIGN_FIELDS_TO_UPDATE, isArray: true })
  @IsArray(list)
  @ArrayUnique(unique)
  @IsIn(CAMPAIGN_FIELDS_TO_UPDATE, {
    each: true,
    message: 'Hay un campo que la campaña no puede pedir.',
  })
  fieldsToUpdate!: CampaignFieldToUpdate[];

  @ApiProperty({ maxLength: 1000 })
  @IsString(text)
  @MaxLength(1000, { message: 'El mensaje de correo admite hasta 1.000 caracteres.' })
  emailMessage!: string;

  @ApiPropertyOptional({ type: [CampaignStageInputDto], maxItems: MAX_CAMPAIGN_STAGES })
  @ValidateIf(present)
  @IsArray(list)
  @ArrayMaxSize(MAX_CAMPAIGN_STAGES, { message: 'Una campaña tiene hasta 6 etapas.' })
  @ValidateNested({ each: true, message: 'Hay una etapa que no es válida.' })
  @Type(() => CampaignStageInputDto)
  stages?: CampaignStageInputDto[];
}

/** Alcance por localidad del colegio o por colegios seleccionados. */
export class CampaignScopeDto {
  @ApiProperty({ enum: CampaignScope })
  @IsIn(Object.values(CampaignScope), { message: 'El alcance no es válido.' })
  scope!: CampaignScope;

  @ApiPropertyOptional({ type: [Number] })
  @ValidateIf(present)
  @IsArray(list)
  @ArrayUnique(unique)
  @IsInt(smallIntId)
  @Min(1, smallIntId)
  @Max(32767, smallIntId)
  scopeLocalityIds?: number[];

  @ApiPropertyOptional({ type: [String] })
  @ValidateIf(present)
  @IsArray(list)
  @ArrayUnique(unique)
  @IsUUID('all', {
    each: true,
    message: 'Cada identificador de institución debe ser un UUID válido.',
  })
  scopeTenantIds?: string[];
}

/** Datos para crear una campaña distrital, incluido su alcance. */
export class DistrictCampaignInputDto
  extends IntersectionType(CampaignInputDto, CampaignScopeDto)
  implements DistrictCampaignInput {}

/** Campos editables de una campaña, sujetos a las reglas de fechas y de Graduados. */
export class CampaignPatchDto
  extends PartialType(OmitType(CampaignInputDto, ['status']), { skipNullProperties: false })
  implements CampaignPatch
{
  @ApiPropertyOptional({ enum: CampaignStatus })
  @ValidateIf(present)
  @IsIn(Object.values(CampaignStatus), { message: 'El estado de la campaña no es válido.' })
  status?: CampaignStatus;
}

/** Campos editables de una distrital, incluido el alcance antes del inicio. */
export class DistrictCampaignPatchDto
  extends IntersectionType(
    CampaignPatchDto,
    PartialType(CampaignScopeDto, { skipNullProperties: false }),
  )
  implements DistrictCampaignPatch {}

/** Paginación, búsqueda por título, tipo y orden de las campañas. */
export class CampaignQueryDto implements CampaignListQuery {
  @ApiPropertyOptional({ enum: CampaignCategory })
  @ValidateIf(present)
  @IsIn(Object.values(CampaignCategory), category)
  category?: CampaignCategory;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @Type(() => Number)
  @IsInt(integer)
  @Min(1, { message: 'Debe ser mayor o igual a uno.' })
  page = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsInt(integer)
  @Min(1, { message: 'Debe ser mayor o igual a uno.' })
  @Max(100, { message: 'Se pueden pedir hasta 100 campañas por página.' })
  pageSize = 20;

  @ApiPropertyOptional({ maxLength: 100 })
  @ValidateIf(present)
  @Transform(trim)
  @IsString(text)
  @MaxLength(100, { message: 'La búsqueda admite hasta 100 caracteres.' })
  search?: string;

  @ApiPropertyOptional({ enum: SORTS, default: '-createdAt' })
  @ValidateIf(present)
  @IsIn(SORTS, { message: 'El campo de orden no es válido.' })
  sort?: string;
}

/** Respuesta del CRUD. Solo el detalle distrital incluye el alcance. */
export class CampaignDetailDto extends OmitType(CampaignInputDto, [
  'endsAt',
  'status',
  'criteria',
  'category',
  'stages',
]) {
  @ApiProperty({ type: [CampaignStageDto] }) stages!: CampaignStageDto[];
  @ApiProperty({ type: CampaignDocumentDto, nullable: true }) document!: CampaignDocumentDto | null;
  @ApiProperty({ enum: CampaignCategory }) category!: CampaignCategory;
  @ApiProperty() canDiscard!: boolean;
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['INSTITUTIONAL', 'DISTRICT'] }) origin!: string;
  @ApiProperty() isSystemCampaign!: boolean;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) endsAt!: string | null;
  @ApiProperty({ enum: CampaignStatus }) status!: CampaignStatus;
  @ApiProperty({ type: CampaignCriteriaDto }) criteria!: CampaignCriteriaDto;
  @ApiProperty({ type: String, nullable: true }) imageUrl!: string | null;
  @ApiPropertyOptional({ enum: CampaignScope }) scope?: CampaignScope;
  @ApiPropertyOptional({ type: [Number] }) scopeLocalityIds?: number[];
  @ApiPropertyOptional({ type: [String] }) scopeTenantIds?: string[];
}

/** Página de campañas con el total del origen consultado. */
export class CampaignPageDto {
  @ApiProperty({ type: [CampaignDetailDto] }) items!: CampaignDetailDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}
