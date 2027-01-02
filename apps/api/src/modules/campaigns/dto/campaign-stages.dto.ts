import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CAMPAIGN_STAGE_LINK_MAX_LENGTH,
  CAMPAIGN_STAGE_MESSAGE_MAX_LENGTH,
  CAMPAIGN_STAGE_NAME_MAX_LENGTH,
  type AdvanceCampaignStageRequest,
  type CampaignStage,
  type CampaignStageInput,
} from '@nexoedu/shared';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

const sent = (_: object, value: unknown) => value !== undefined;
const sentWithValue = (_: object, value: unknown) => value !== undefined && value !== null;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const messageLength = { message: 'El mensaje de la etapa admite hasta 500 caracteres.' };

/** Enlace y fecha estimada, iguales al escribir una etapa y al pasar a ella. */
class StageExtrasDto {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: CAMPAIGN_STAGE_LINK_MAX_LENGTH })
  @ValidateIf(sentWithValue)
  // Solo http(s): este texto termina en un enlace que abre el estudiante.
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'El enlace debe empezar por https:// y ser válido.' },
  )
  @MaxLength(CAMPAIGN_STAGE_LINK_MAX_LENGTH, {
    message: 'El enlace admite hasta 300 caracteres.',
  })
  link?: string | null;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @ValidateIf(sentWithValue)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Usa el formato AAAA-MM-DD.' })
  @IsDateString({ strict: true }, { message: 'La fecha no es válida.' })
  estimatedEndDate?: string | null;
}

/** Una etapa escrita por quien lanza la campaña. */
export class CampaignStageInputDto extends StageExtrasDto implements CampaignStageInput {
  @ApiProperty({ maxLength: CAMPAIGN_STAGE_NAME_MAX_LENGTH })
  @Transform(trim)
  @IsString({ message: 'El nombre de la etapa debe ser un texto.' })
  @IsNotEmpty({ message: 'Escribe el nombre de la etapa.' })
  @MaxLength(CAMPAIGN_STAGE_NAME_MAX_LENGTH, {
    message: 'El nombre de la etapa admite hasta 60 caracteres.',
  })
  name!: string;

  @ApiPropertyOptional({ maxLength: CAMPAIGN_STAGE_MESSAGE_MAX_LENGTH })
  @ValidateIf(sent)
  @Transform(trim)
  @IsString({ message: 'El mensaje debe ser un texto.' })
  @MaxLength(CAMPAIGN_STAGE_MESSAGE_MAX_LENGTH, messageLength)
  message?: string;
}

/** Datos para pasar a la etapa siguiente. */
export class AdvanceCampaignStageDto extends StageExtrasDto implements AdvanceCampaignStageRequest {
  @ApiProperty({ minimum: 0, description: 'Posición, desde 0, de la etapa en curso.' })
  @IsInt({ message: 'Debe ser un número entero.' })
  @Min(0, { message: 'Debe ser mayor o igual a cero.' })
  fromStage!: number;

  @ApiProperty({ maxLength: CAMPAIGN_STAGE_MESSAGE_MAX_LENGTH })
  @Transform(trim)
  @IsString({ message: 'El mensaje debe ser un texto.' })
  @IsNotEmpty({ message: 'Escribe el mensaje para los inscritos.' })
  @MaxLength(CAMPAIGN_STAGE_MESSAGE_MAX_LENGTH, messageLength)
  message!: string;

  @ApiProperty({ description: 'Enviar también un correo a los inscritos.' })
  @IsBoolean({ message: 'Debe ser verdadero o falso.' })
  sendEmail!: boolean;
}

/** Etapa en las respuestas. */
export class CampaignStageDto implements CampaignStage {
  @ApiProperty() name!: string;
  @ApiProperty() message!: string;
  @ApiProperty({ type: String, nullable: true }) link!: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true }) estimatedEndDate!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) startedAt!: string | null;
}
