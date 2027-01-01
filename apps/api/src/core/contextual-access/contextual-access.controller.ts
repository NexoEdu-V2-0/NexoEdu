import { Body, Controller, Delete, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Role, type ContextualAccessSession } from '@nexoedu/shared';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import { ContextualAccessService } from './contextual-access.service';
import {
  ContextualAccessSessionDto,
  OpenContextualAccessDto,
} from './dto/open-contextual-access.dto';

/** Abre y cierra el modo soporte del superadmin (HU-21). */
@ApiTags('Acceso contextual')
@ApiBearerAuth()
@ApiErrorResponses({ 403: 'Solo el superadmin.' })
@Roles(Role.SUPER_ADMIN)
@Controller()
export class ContextualAccessController {
  constructor(private readonly access: ContextualAccessService) {}

  /** Abre un acceso de solo lectura al colegio durante 30 minutos. */
  @Post('tenants/:id/contextual-access')
  @SensitiveThrottle()
  @ApiOperation({
    summary: 'Abrir acceso contextual a una institución',
    description:
      '**Rol:** Superadmin\n\nDura 30 minutos y es de solo lectura. Cierra cualquier otra sesión abierta del superadmin. Queda auditado (el motivo no va en la auditoría).',
  })
  @ApiCreatedResponse({ type: ContextualAccessSessionDto })
  @ApiParam({ name: 'id', description: 'Id de la institución.', format: 'uuid' })
  @ApiErrorResponses(
    {
      400: 'El id o el motivo no son válidos.',
      404: 'La institución no existe.',
      409: 'La institución no está activa.',
    },
    { throttle: true },
  )
  open(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: OpenContextualAccessDto,
  ): Promise<ContextualAccessSession> {
    return this.access.open(id, input.reason);
  }

  /** Cierra el acceso abierto; responde 204 aunque no hubiera ninguno. */
  @Delete('contextual-access')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Salir del acceso contextual',
    description: '**Rol:** Superadmin\n\nResponde 204 aunque no haya ninguna sesión abierta.',
  })
  @ApiNoContentResponse()
  close(): Promise<void> {
    return this.access.close();
  }
}
