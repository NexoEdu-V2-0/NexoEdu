import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiParam,
} from '@nestjs/swagger';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
import { Role, type MyExitRequestItem, type MyExitRequestsResponse } from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import {
  CreateExitRequestDto,
  MyExitRequestItemDto,
  MyExitRequestsResponseDto,
} from './dto/exit-request.dto';
import { ExitRequestsService } from './exit-requests.service';

/** "Mis trámites": solicitudes de traslado o retiro del estudiante de la sesión. */
@ApiTags('Mis trámites')
@ApiBearerAuth()
@ApiErrorResponses({
  403: 'Tu rol no tiene permiso para esta acción o no has aceptado la política vigente de la institución (CONSENT_REQUIRED).',
})
@Roles(Role.STUDENT)
@TenantScoped()
@Controller('me/exit-requests')
export class MyExitRequestsController {
  constructor(private readonly requests: ExitRequestsService) {}

  /** Solicitudes propias y si puede enviar otra. */
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Consultar mis solicitudes de traslado o retiro',
    description: '**Rol:** Estudiante\n\nDe la más reciente a la más antigua.',
  })
  @ApiOkResponse({ type: MyExitRequestsResponseDto })
  @ApiErrorResponses({ 404: 'No tienes un perfil de estudiante.' })
  list(): Promise<MyExitRequestsResponse> {
    return this.requests.listOwn();
  }

  /** Envía una solicitud a su colegio. */
  @Post()
  @SensitiveThrottle()
  @ApiOperation({
    summary: 'Solicitar traslado o retiro',
    description:
      '**Rol:** Estudiante\n\nSi el estudiante es menor de edad, la confirma su acudiente con sus datos. Solo puede haber una pendiente y el estudiante debe estar activo.',
  })
  @ApiCreatedResponse({ type: MyExitRequestItemDto })
  @ApiErrorResponses(
    {
      400: 'Falta el motivo o los datos del acudiente.',
      404: 'No tienes un perfil de estudiante.',
      409: 'Ya tiene una solicitud pendiente o no está activo.',
    },
    { throttle: true },
  )
  create(@Body() input: CreateExitRequestDto): Promise<MyExitRequestItem> {
    return this.requests.create(input);
  }

  /** Cancela una solicitud propia que sigue pendiente. */
  @Post(':id/cancel')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Cancelar mi solicitud pendiente',
    description: '**Rol:** Estudiante\n\nUna solicitud ajena responde 404, no 403.',
  })
  @ApiNoContentResponse()
  @ApiParam({ name: 'id', description: 'Id de la solicitud.', format: 'uuid' })
  @ApiErrorResponses({
    404: 'No existe o no es tuya.',
    409: 'Ya se respondió o ya estaba cancelada.',
  })
  cancel(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.requests.cancel(id);
  }
}
