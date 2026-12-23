import { ApiProperty } from '@nestjs/swagger';
import type {
  LoginMfaRequest,
  MfaSetupRequest,
  MfaSetupResponse,
  MfaVerifyRequest,
} from '@nexoedu/shared';
import { IsNotEmpty, IsString, Matches } from 'class-validator';
import { MFA_CODE_PATTERN } from '../mfa.rules';

const CODE_MESSAGE = 'El código son 6 dígitos.';

/** Contraseña actual para empezar a configurar el MFA. */
export class MfaSetupDto implements MfaSetupRequest {
  @ApiProperty({ format: 'password', writeOnly: true })
  @IsString({ message: 'Escribe la contraseña actual.' })
  @IsNotEmpty({ message: 'La contraseña actual es obligatoria.' })
  currentPassword!: string;
}

/** URI para dibujar el QR. */
export class MfaSetupResponseDto implements MfaSetupResponse {
  @ApiProperty({ example: 'otpauth://totp/NexoEdu:...' })
  otpauthUrl!: string;
}

/** Primer código de la app de autenticación. */
export class MfaVerifyDto implements MfaVerifyRequest {
  @ApiProperty({ example: '123456', writeOnly: true })
  @Matches(MFA_CODE_PATTERN, { message: CODE_MESSAGE })
  code!: string;
}

/** Reto del login más el código del celular. */
export class LoginMfaDto implements LoginMfaRequest {
  @ApiProperty({ writeOnly: true })
  @IsString({ message: 'Envía el mfaToken del inicio de sesión.' })
  @IsNotEmpty({ message: 'Envía el mfaToken del inicio de sesión.' })
  mfaToken!: string;

  @ApiProperty({ example: '123456', writeOnly: true })
  @Matches(MFA_CODE_PATTERN, { message: CODE_MESSAGE })
  code!: string;
}
