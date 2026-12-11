import { ApiProperty } from '@nestjs/swagger';
import type { LoginRequest } from '@nexoedu/shared';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';
import { normalizeEmail } from '../../../common/utils/normalize-email';

/** Credenciales que el controlador valida antes de iniciar sesión. */
export class LoginDto implements LoginRequest {
  @ApiProperty({ format: 'email' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeEmail(value) : value,
  )
  @IsEmail()
  email!: string;

  @ApiProperty({ format: 'password', writeOnly: true })
  @IsString()
  @IsNotEmpty()
  password!: string;
}
