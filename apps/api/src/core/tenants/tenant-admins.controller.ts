import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiGoneResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role, type TenantAdmin } from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateTenantAdminDto, UpdateTenantAdminStatusDto } from './dto/tenant-admin.dto';
import { TenantAdminDto } from './dto/tenant-detail.dto';
import { TenantAdminsService } from './tenant-admins.service';

/** Administradores de un colegio. Todo es solo para el superadmin. */
@ApiTags('Colegios')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Solo el superadmin puede gestionar administradores.' })
@Roles(Role.SUPER_ADMIN)
@Controller('tenants')
export class TenantAdminsController {
  constructor(private readonly admins: TenantAdminsService) {}

  /** Agrega un administrador al colegio y le manda la invitación. */
  @Post(':id/admins')
  @ApiOperation({
    summary: 'Agregar un administrador a un colegio',
    description:
      'Crea una cuenta nueva en PENDING_ACTIVATION y le envía la invitación. Un colegio puede tener varios administradores.',
  })
  @ApiCreatedResponse({ type: TenantAdminDto })
  @ApiBadRequestResponse({ description: 'Correo inválido o campos desconocidos.' })
  @ApiNotFoundResponse({ description: 'El colegio no existe.' })
  @ApiConflictResponse({ description: 'El colegio no está listo o el correo ya tiene cuenta.' })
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
      'DISABLED cierra su membresía, deshabilita la cuenta y revoca sus sesiones y enlaces. ACTIVE abre una membresía nueva.',
  })
  @ApiOkResponse({ type: TenantAdminDto })
  @ApiBadRequestResponse({ description: 'Estado inválido o campos desconocidos.' })
  @ApiNotFoundResponse({ description: 'El colegio no existe o el usuario no es admin de él.' })
  @ApiConflictResponse({ description: 'Al reactivar, la cuenta ya administra otro colegio.' })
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
  @ApiOperation({ summary: 'Reenviar la invitación a un administrador' })
  @ApiNoContentResponse({ description: 'Invitación enviada.' })
  @ApiNotFoundResponse({ description: 'El colegio no existe o el usuario no es su admin activo.' })
  @ApiConflictResponse({ description: 'El colegio no está listo.' })
  @ApiGoneResponse({ description: 'La cuenta ya fue activada.' })
  resendInvitation(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<void> {
    return this.admins.resendInvitation(id, userId);
  }
}
