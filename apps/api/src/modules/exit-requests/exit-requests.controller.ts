import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiParam,
} from '@nestjs/swagger';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
import { Role, type ExitRequestItem, type PageResult } from '@nexoedu/shared';
import { NoContextualAccess } from '../../common/decorators/no-contextual-access.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import {
  ExitRequestPageDto,
  ListExitRequestsQueryDto,
  RejectExitRequestDto,
  WithdrawStudentDto,
} from './dto/exit-request.dto';
import { ExitRequestsService } from './exit-requests.service';

/**
 * Traslados y retiros del colegio. Cerrado al modo soporte: el trámite es entre el
 * colegio y la familia, y el superadmin solo lo ve en la auditoría.
 */
@ApiTags('Traslados y retiros')
@ApiBearerAuth()
@ApiErrorResponses({ 403: 'Solo el administrador de una institución activa.' })
@Roles(Role.INSTITUTION_ADMIN)
@TenantScoped()
@NoContextualAccess()
@Controller()
export class ExitRequestsController {
  constructor(private readonly requests: ExitRequestsService) {}

  /** Solicitudes del colegio, con las pendientes primero. */
  @Get('exit-requests')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Listar las solicitudes de traslado o retiro de la institución',
    description:
      '**Rol:** Administrador de la institución\n\nLas pendientes primero. No está disponible en acceso contextual (soporte).',
  })
  @ApiOkResponse({ type: ExitRequestPageDto })
  @ApiErrorResponses({ 400: 'El filtro o la paginación no son válidos.' })
  list(@Query() query: ListExitRequestsQueryDto): Promise<PageResult<ExitRequestItem>> {
    return this.requests.list(query);
  }

  /** Acepta una solicitud: el estudiante queda retirado y pierde el acceso. */
  @Post('exit-requests/:id/accept')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Aceptar una solicitud y retirar al estudiante',
    description:
      '**Rol:** Administrador de la institución\n\nEl estudiante queda retirado y pierde el acceso. No está disponible en acceso contextual (soporte).',
  })
  @ApiNoContentResponse()
  @ApiParam({ name: 'id', description: 'Id de la solicitud.', format: 'uuid' })
  @ApiErrorResponses({
    404: 'No existe o no es de esta institución.',
    409: 'Ya se respondió o el estudiante no se puede retirar.',
  })
  accept(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.requests.accept(id);
  }

  /** Rechaza una solicitud con una respuesta escrita. */
  @Post('exit-requests/:id/reject')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Rechazar una solicitud',
    description:
      '**Rol:** Administrador de la institución\n\nEl estudiante sigue activo y puede volver a pedirlo. No está disponible en acceso contextual (soporte).',
  })
  @ApiNoContentResponse()
  @ApiParam({ name: 'id', description: 'Id de la solicitud.', format: 'uuid' })
  @ApiErrorResponses({
    400: 'Falta la respuesta para el estudiante.',
    404: 'No existe o no es de esta institución.',
    409: 'Ya se respondió o se canceló.',
  })
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: RejectExitRequestDto,
  ): Promise<void> {
    return this.requests.reject(id, input);
  }

  /** Retira a un estudiante sin que haya enviado una solicitud. */
  @Post('students/:id/withdraw')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Retirar a un estudiante de la institución',
    description:
      '**Rol:** Administrador de la institución\n\nRetiro directo. Si hay una solicitud pendiente, se responde primero. No está disponible en acceso contextual (soporte).',
  })
  @ApiNoContentResponse()
  @ApiParam({ name: 'id', description: 'Id del estudiante.', format: 'uuid' })
  @ApiErrorResponses({
    400: 'Falta el motivo o el trámite no es válido.',
    404: 'No existe o no es de esta institución.',
    409: 'Ya está retirado, es egresado o tiene una solicitud pendiente.',
  })
  withdraw(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: WithdrawStudentDto,
  ): Promise<void> {
    return this.requests.withdrawDirectly(id, input);
  }
}
