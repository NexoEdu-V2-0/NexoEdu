import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Role, type TenantAdmin } from '@nexoedu/shared';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateTenantAdminDto, UpdateTenantAdminStatusDto } from './dto/tenant-admin.dto';
import { TenantAdminDto } from './dto/tenant-detail.dto';
import { TenantAdminsService } from './tenant-admins.service';

/** Administradores de un colegio. Todo es solo para el superadmin. */
@ApiTags('Instituciones')
@ApiBearerAuth()
@ApiErrorResponses({ 403: 'Solo el superadmin puede gestionar administradores.' })
@Roles(Role.SUPER_ADMIN)
@Controller('tenants')
export class TenantAdminsController {
  constructor(private readonly admins: TenantAdminsService) {}

  /** Agrega un administrador al colegio y le manda la invitación. */
  @Post(':id/admins')
  @ApiOperation({
    summary: 'Agregar un administrador a una institución',
    description:
      '**Rol:** Superadmin\n\nCrea una cuenta nueva en PENDING_ACTIVATION y le envía la invitación. Una institución puede tener varios administradores.',
  })
  @ApiCreatedResponse({ type: TenantAdminDto })
  @ApiParam({ name: 'id', description: 'Id de la institución.', format: 'uuid' })
  @ApiErrorResponses({
    400: 'Correo inválido o campos desconocidos.',
    404: 'La institución no existe.',
    409: 'La institución no está lista o el correo ya tiene cuenta.',
  })
  create(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: CreateTenantAdminDto,
  ): Promise<TenantAdmin> {
    return this.admins.create(id, input);
  }

  /** Desactiva o reactiva a un administrador del colegio. */
  @Patch(':id/admins/:userId')
  @ApiOperation({
    summary: 'Desactivar o reactivar a un administrador',
    description:
      '**Rol:** Superadmin\n\nDISABLED cierra su membresía, deshabilita la cuenta y revoca sus sesiones y enlaces. ACTIVE abre una membresía nueva.',
  })
  @ApiOkResponse({ type: TenantAdminDto })
  @ApiParam({ name: 'id', description: 'Id de la institución.', format: 'uuid' })
  @ApiParam({ name: 'userId', description: 'Id de la cuenta del administrador.', format: 'uuid' })
  @ApiErrorResponses({
    400: 'Estado inválido o campos desconocidos.',
    404: 'La institución no existe o el usuario no es admin de él.',
    409: 'Al reactivar, la cuenta ya administra otra institución.',
  })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() input: UpdateTenantAdminStatusDto,
  ): Promise<TenantAdmin> {
    return this.admins.updateStatus(id, userId, input);
  }

  /** Reenvía la invitación; el enlace anterior deja de servir. */
  @Post(':id/admins/:userId/resend-invitation')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Reenviar la invitación a un administrador',
    description: '**Rol:** Superadmin\n\nEmite un enlace nuevo y el anterior deja de servir.',
  })
  @ApiNoContentResponse({ description: 'Invitación enviada.' })
  @ApiParam({ name: 'id', description: 'Id de la institución.', format: 'uuid' })
  @ApiParam({ name: 'userId', description: 'Id de la cuenta del administrador.', format: 'uuid' })
  @ApiErrorResponses({
    404: 'La institución no existe o el usuario no es su admin activo.',
    409: 'La institución no está lista.',
    410: 'La cuenta ya fue activada.',
  })
  resendInvitation(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<void> {
    return this.admins.resendInvitation(id, userId);
  }
}
