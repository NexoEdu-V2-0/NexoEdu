import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import {
  CAMPAIGN_FIELDS_TO_UPDATE,
  CampaignCategory,
  CampaignOrigin,
  CampaignStatus,
  EnrollmentStatus,
  OccupationStatus,
  type CampaignDataUpdate,
  type CampaignFieldToUpdate,
  type MyCampaignCard,
  type MyEnrollment,
} from '@nexoedu/shared';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { MyCampaignDocumentDto } from './campaign-document.dto';
import { CampaignStageDto } from './campaign-stages.dto';

// `undefined` = no se mandó (queda igual). `null` se acepta solo en los
// campos opcionales, para borrarlos.
const sent = (_: object, value: unknown) => value !== undefined;
const sentWithValue = (_: object, value: unknown) => value !== undefined && value !== null;
const lowerTrim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/** Cuerpo de `PUT /me/campaigns/:origin/:id/data`. Documento, nacimiento y colegio no existen aquí. */
export class CampaignDataUpdateDto implements CampaignDataUpdate {
  @ApiPropertyOptional({
    format: 'email',
    description: 'Correo de contacto (no el de inicio de sesión).',
  })
  @ValidateIf(sent)
  @Transform(lowerTrim)
  @IsEmail({}, { message: 'Escribe un correo válido.' })
  @MaxLength(254, { message: 'El correo debe tener como máximo 254 caracteres.' })
  email?: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 30 })
  @ValidateIf(sentWithValue)
  @IsString({ message: 'El teléfono debe ser texto.' })
  @MaxLength(30, { message: 'El teléfono debe tener como máximo 30 caracteres.' })
  phone?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 200 })
  @ValidateIf(sentWithValue)
  @IsString({ message: 'La dirección debe ser texto.' })
  @MaxLength(200, { message: 'La dirección debe tener como máximo 200 caracteres.' })
  address?: string | null;

  @ApiPropertyOptional()
  @ValidateIf(sent)
  @IsInt({ message: 'El id de la localidad debe ser un número entero.' })
  localityId?: number;

  @ApiPropertyOptional()
  @ValidateIf(sent)
  @IsInt({ message: 'El id del barrio debe ser un número entero.' })
  neighborhoodId?: number;

  @ApiPropertyOptional({ enum: Object.values(OccupationStatus), nullable: true })
  @ValidateIf(sentWithValue)
  @IsIn(Object.values(OccupationStatus), { message: 'La ocupación no es válida.' })
  occupationStatus?: OccupationStatus | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 150,
    description: 'Dónde estudia. Solo con STUDYING o BOTH.',
  })
  @ValidateIf(sentWithValue)
  @IsString({ message: 'El lugar debe ser texto.' })
  @MaxLength(150, { message: 'El lugar debe tener como máximo 150 caracteres.' })
  studyPlace?: string | null;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Desde cuándo estudia; no puede ser futura.',
  })
  @ValidateIf(sentWithValue)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Usa el formato AAAA-MM-DD.' })
  @IsDateString({ strict: true }, { message: 'La fecha no es válida.' })
  studySince?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 150,
    description: 'Dónde trabaja. Solo con WORKING o BOTH.',
  })
  @ValidateIf(sentWithValue)
  @IsString({ message: 'El lugar debe ser texto.' })
  @MaxLength(150, { message: 'El lugar debe tener como máximo 150 caracteres.' })
  workPlace?: string | null;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Desde cuándo trabaja; no puede ser futura.',
  })
  @ValidateIf(sentWithValue)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Usa el formato AAAA-MM-DD.' })
  @IsDateString({ strict: true }, { message: 'La fecha no es válida.' })
  workSince?: string | null;
}

/** Tarjeta de Mis campañas. */
export class MyCampaignCardDto implements MyCampaignCard {
  @ApiProperty({ enum: Object.values(CampaignOrigin) })
  origin!: CampaignOrigin;

  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  description!: string;

  @ApiProperty({ enum: CampaignCategory })
  category!: CampaignCategory;

  @ApiProperty({ format: 'date-time' })
  startsAt!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  endsAt!: string | null;

  @ApiProperty()
  isSystemCampaign!: boolean;

  @ApiProperty({ enum: CAMPAIGN_FIELDS_TO_UPDATE, isArray: true })
  fieldsToUpdate!: CampaignFieldToUpdate[];

  @ApiProperty({ type: String, nullable: true })
  imageUrl!: string | null;

  @ApiProperty({ enum: Object.values(EnrollmentStatus), nullable: true })
  enrollmentStatus!: EnrollmentStatus | null;
}

/** Campaña en la que el estudiante se inscribió, aunque ya haya cerrado. */
export class MyEnrollmentDto
  extends OmitType(MyCampaignCardDto, ['enrollmentStatus'])
  implements MyEnrollment
{
  @ApiProperty({ enum: Object.values(EnrollmentStatus) })
  enrollmentStatus!: EnrollmentStatus;

  @ApiProperty({ enum: Object.values(CampaignStatus) })
  status!: CampaignStatus;

  @ApiProperty({ format: 'date-time' })
  enrolledAt!: string;

  @ApiProperty({ format: 'date-time' })
  enrollmentUpdatedAt!: string;

  @ApiProperty({ description: 'Si todavía puede completar o corregir sus datos.' })
  canUpdateData!: boolean;

  @ApiProperty({ type: [CampaignStageDto] })
  stages!: CampaignStageDto[];

  @ApiProperty({ type: MyCampaignDocumentDto, nullable: true })
  document!: MyCampaignDocumentDto | null;
}
