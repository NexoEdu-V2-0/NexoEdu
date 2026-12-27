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
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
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
@Roles(Role.STUDENT)
@TenantScoped()
@Controller('me/exit-requests')
export class MyExitRequestsController {
  constructor(private readonly requests: ExitRequestsService) {}

  /** Solicitudes propias y si puede enviar otra. */
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Consultar mis solicitudes de traslado o retiro' })
  @ApiOkResponse({ type: MyExitRequestsResponseDto })
  list(): Promise<MyExitRequestsResponse> {
    return this.requests.listOwn();
  }

  /** Envía una solicitud a su colegio. */
  @Post()
  @SensitiveThrottle()
  @ApiOperation({
    summary: 'Solicitar traslado o retiro',
    description: 'Si el estudiante es menor de edad, la confirma su acudiente con sus datos.',
  })
  @ApiCreatedResponse({ type: MyExitRequestItemDto })
  @ApiBadRequestResponse({ description: 'Falta el motivo o los datos del acudiente.' })
  @ApiConflictResponse({ description: 'Ya tiene una solicitud pendiente o no está activo.' })
  create(@Body() input: CreateExitRequestDto): Promise<MyExitRequestItem> {
    return this.requests.create(input);
  }

  /** Cancela una solicitud propia que sigue pendiente. */
  @Post(':id/cancel')
  @HttpCode(204)
  @ApiOperation({ summary: 'Cancelar mi solicitud pendiente' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'No existe o no es tuya.' })
  @ApiConflictResponse({ description: 'Ya se respondió o ya estaba cancelada.' })
  cancel(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.requests.cancel(id);
  }
}
