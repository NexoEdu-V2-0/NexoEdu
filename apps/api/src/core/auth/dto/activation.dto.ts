import { ApiProperty } from '@nestjs/swagger';
import type { ActivateAccountRequest, ActivationInfoResponse } from '@nexoedu/shared';
import { IsString, MinLength } from 'class-validator';

/** Credenciales para activar una cuenta invitada. */
export class ActivateAccountDto implements ActivateAccountRequest {
  @ApiProperty({ writeOnly: true })
  @IsString()
  token!: string;

  @ApiProperty({ format: 'password', minLength: 10, writeOnly: true })
  @IsString()
  @MinLength(10)
  password!: string;
}

/** Información necesaria para mostrar el formulario de activación. */
export class ActivationInfoDto implements ActivationInfoResponse {
  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty()
  requiresGuardianConsent!: boolean;
}
