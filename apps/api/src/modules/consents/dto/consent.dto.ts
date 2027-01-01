import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CONSENT_POLICY_MAX_LENGTH,
  ConsentGivenBy,
  type ConsentGuardian,
  type ConsentRequest,
  type ConsentStatus,
  type CurrentConsentPolicy,
  type UpdateConsentPolicyRequest,
} from '@nexoedu/shared';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsObject,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

/** Identifica al acudiente que autoriza desde la cuenta de un menor. */
export class GuardianDto implements ConsentGuardian {
  @ApiProperty()
  @IsString()
  @Matches(/\S/u)
  fullName!: string;

  @ApiProperty()
  @IsString()
  @Matches(/\S/u)
  documentTypeCode!: string;

  @ApiProperty()
  @IsString()
  @Matches(/^[\p{L}\p{N}]+$/u)
  documentNumber!: string;

  @ApiProperty()
  @IsString()
  @Matches(/\S/u)
  relationship!: string;
}

/** Solicitud de aceptación del titular o del acudiente. */
export class ConsentDto implements ConsentRequest {
  @ApiProperty({ enum: ConsentGivenBy, enumName: 'ConsentGivenBy' })
  @IsEnum(ConsentGivenBy)
  givenBy!: ConsentGivenBy;

  @ApiPropertyOptional({ type: GuardianDto })
  @ValidateIf((_: unknown, value: unknown) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => GuardianDto)
  guardian?: GuardianDto;
}

/** Texto plano que el administrador publica en una nueva versión. */
export class UpdateConsentPolicyDto implements UpdateConsentPolicyRequest {
  @ApiProperty({ maxLength: CONSENT_POLICY_MAX_LENGTH })
  @IsString()
  @Matches(/\S/u)
  @MaxLength(CONSENT_POLICY_MAX_LENGTH)
  content!: string;
}

/** Estado del estudiante frente a la versión vigente. */
export class ConsentStatusDto implements ConsentStatus {
  @ApiProperty()
  mustConsent!: boolean;

  @ApiProperty()
  requiresGuardianConsent!: boolean;
}

/** Política vigente, con fecha de publicación en UTC. */
export class CurrentConsentPolicyDto implements CurrentConsentPolicy {
  @ApiProperty()
  version!: string;

  @ApiProperty()
  content!: string;

  @ApiProperty({ format: 'date-time' })
  publishedAt!: string;

  @ApiProperty({
    description: 'true mientras la institución siga con el texto base de NexoEdu (base-2026-12).',
  })
  isBaseText!: boolean;
}
