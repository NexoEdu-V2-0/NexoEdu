import { Body, Controller, Delete, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role, type ContextualAccessSession } from '@nexoedu/shared';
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
@ApiForbiddenResponse({ description: 'Solo el superadmin.' })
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
      'Dura 30 minutos y es de solo lectura. Cierra cualquier otra sesión abierta del superadmin.',
  })
  @ApiCreatedResponse({ type: ContextualAccessSessionDto })
  @ApiBadRequestResponse({ description: 'El id o el motivo no son válidos.' })
  @ApiNotFoundResponse({ description: 'La institución no existe.' })
  @ApiConflictResponse({ description: 'La institución no está activa.' })
  open(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: OpenContextualAccessDto,
  ): Promise<ContextualAccessSession> {
    return this.access.open(id, input.reason);
  }

  /** Cierra el acceso abierto; responde 204 aunque no hubiera ninguno. */
  @Delete('contextual-access')
  @HttpCode(204)
  @ApiOperation({ summary: 'Salir del acceso contextual' })
  @ApiNoContentResponse()
  close(): Promise<void> {
    return this.access.close();
  }
}
