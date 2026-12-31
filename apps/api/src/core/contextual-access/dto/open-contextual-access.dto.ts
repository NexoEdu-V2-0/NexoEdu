import { ApiProperty } from '@nestjs/swagger';
import {
  CONTEXTUAL_ACCESS_REASON_MAX_LENGTH,
  CONTEXTUAL_ACCESS_REASON_MIN_LENGTH,
  type ContextualAccessSession,
  type OpenContextualAccessRequest,
} from '@nexoedu/shared';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';
import { REASON_LENGTH_MESSAGE } from '../contextual-access.errors';
import { normalizeReason } from '../contextual-access.rules';

/** Cuerpo de `POST /tenants/:id/contextual-access`. */
export class OpenContextualAccessDto implements OpenContextualAccessRequest {
  @ApiProperty({
    example: 'Revisar una carga que la institución reportó con errores',
    minLength: CONTEXTUAL_ACCESS_REASON_MIN_LENGTH,
    maxLength: CONTEXTUAL_ACCESS_REASON_MAX_LENGTH,
  })
  @Transform(({ value }: { value: unknown }) => normalizeReason(value))
  @IsString()
  @Length(CONTEXTUAL_ACCESS_REASON_MIN_LENGTH, CONTEXTUAL_ACCESS_REASON_MAX_LENGTH, {
    message: REASON_LENGTH_MESSAGE,
  })
  reason!: string;
}

/** Respuesta al abrir el acceso, para Swagger. */
export class ContextualAccessSessionDto implements ContextualAccessSession {
  @ApiProperty({ format: 'uuid' }) tenantId!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
}
