import { ApiProperty } from '@nestjs/swagger';
import type {
  ChangePasswordRequest,
  ForgotPasswordRequest,
  ForgotPasswordResponse,
  ResetPasswordRequest,
} from '@nexoedu/shared';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';
import { normalizeEmail } from '../../../common/utils/normalize-email';

/** Correo de la cuenta que pide un enlace de restablecimiento. */
export class ForgotPasswordDto implements ForgotPasswordRequest {
  @ApiProperty({ format: 'email' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeEmail(value) : value,
  )
  @IsEmail({}, { message: 'Escribe un correo válido.' })
  email!: string;
}

/** Respuesta genérica a una solicitud de restablecimiento. */
export class ForgotPasswordResponseDto implements ForgotPasswordResponse {
  @ApiProperty()
  message!: string;
}

/** Enlace de un solo uso y nueva contraseña. */
export class ResetPasswordDto implements ResetPasswordRequest {
  @ApiProperty({ writeOnly: true })
  @IsString({ message: 'Envía el token del enlace.' })
  token!: string;

  @ApiProperty({ format: 'password', minLength: 10, writeOnly: true })
  @IsString({ message: 'Escribe la nueva contraseña.' })
  newPassword!: string;
}

/** Contraseña actual y nueva contraseña de la sesión autenticada. */
export class ChangePasswordDto implements ChangePasswordRequest {
  @ApiProperty({ format: 'password', writeOnly: true })
  @IsString({ message: 'Escribe la contraseña actual.' })
  @IsNotEmpty({ message: 'La contraseña actual es obligatoria.' })
  currentPassword!: string;

  @ApiProperty({ format: 'password', minLength: 10, writeOnly: true })
  @IsString({ message: 'Escribe la nueva contraseña.' })
  newPassword!: string;
}
