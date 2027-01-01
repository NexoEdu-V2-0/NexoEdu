import { ApiProperty } from '@nestjs/swagger';
import type {
  CreateTenantAdminRequest,
  TenantAdminStatus,
  UpdateTenantAdminStatusRequest,
} from '@nexoedu/shared';
import { Transform } from 'class-transformer';
import { IsEmail, IsIn, MaxLength } from 'class-validator';
import { normalizeEmail } from '../../../common/utils/normalize-email';

/** Cuerpo de `POST /tenants/:id/admins`: invita a un administrador nuevo. */
export class CreateTenantAdminDto implements CreateTenantAdminRequest {
  @ApiProperty({ format: 'email', example: 'coordinacion@colegio.edu.co' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeEmail(value) : value,
  )
  @IsEmail({}, { message: 'El correo del administrador no es válido.' })
  @MaxLength(254)
  email!: string;
}

/** Cuerpo de `PATCH /tenants/:id/admins/:userId`: desactiva o reactiva a un admin. */
export class UpdateTenantAdminStatusDto implements UpdateTenantAdminStatusRequest {
  @ApiProperty({ enum: ['ACTIVE', 'DISABLED'], enumName: 'TenantAdminStatus' })
  @IsIn(['ACTIVE', 'DISABLED'], { message: 'El estado debe ser ACTIVE o DISABLED.' })
  status!: TenantAdminStatus;
}
