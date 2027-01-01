import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Role,
  type LoginResponse,
  type MfaChallengeResponse,
  type SessionUser,
} from '@nexoedu/shared';

/** Identidad de sesión publicada en Swagger. */
export class SessionUserDto implements SessionUser {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  role!: Role;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  tenantId!: string | null;

  @ApiProperty({ type: String, nullable: true })
  tenantName!: string | null;

  @ApiProperty()
  mustConsent!: boolean;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description:
      'Primer nombre y primer apellido del estudiante. Null para el admin y el superadmin, que no tienen nombre guardado.',
    example: 'Valentina Rojas',
  })
  displayName?: string | null;

  @ApiPropertyOptional({ description: 'Solo para el superadmin: si tiene el MFA activo.' })
  mfaEnabled?: boolean;
}

/** Respuesta Swagger de inicio y renovación de sesión. */
export class LoginResponseDto implements LoginResponse {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty({ description: 'Duración del token de acceso en segundos.' })
  expiresIn!: number;

  @ApiProperty({ type: SessionUserDto })
  user!: SessionUserDto;
}

/** Respuesta Swagger del login cuando falta el código del MFA. */
export class MfaChallengeResponseDto implements MfaChallengeResponse {
  @ApiProperty({ enum: [true] })
  mfaRequired!: true;

  @ApiProperty({ description: 'Solo sirve para POST /auth/login/mfa.' })
  mfaToken!: string;

  @ApiProperty({ description: 'Duración del mfaToken en segundos.' })
  expiresIn!: number;
}
