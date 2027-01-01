import {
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
import type { NotificationItem, PageResult, UnreadCountResponse } from '@nexoedu/shared';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { ListNotificationsQueryDto } from './dto/list-notifications.query.dto';
import { NotificationPageDto, UnreadCountDto } from './dto/notification.dto';
import { NotificationsService } from './notifications.service';

/**
 * Notificaciones del usuario autenticado, de cualquier rol. No lleva
 * `@TenantScoped()`: viven en `public` y el superadmin también las tiene.
 */
@ApiTags('Notificaciones')
@ApiBearerAuth()
@ApiErrorResponses({
  403: 'Un estudiante que no ha aceptado la política vigente de la institución (CONSENT_REQUIRED).',
})
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  /** Lista las notificaciones propias, la más reciente primero. */
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Listar mis notificaciones',
    description:
      '**Rol:** Superadmin, Administrador de la institución, Estudiante\n\nSolo las propias, la más reciente primero.',
  })
  @ApiOkResponse({ type: NotificationPageDto })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListNotificationsQueryDto,
  ): Promise<PageResult<NotificationItem>> {
    return this.notifications.list(user.id, query);
  }

  /** Cuenta las notificaciones propias sin leer (para la campana). */
  @Get('unread-count')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Contar mis notificaciones sin leer',
    description:
      '**Rol:** Superadmin, Administrador de la institución, Estudiante\n\nSolo cuenta las propias.',
  })
  @ApiOkResponse({ type: UnreadCountDto })
  unreadCount(@CurrentUser() user: AuthenticatedUser): Promise<UnreadCountResponse> {
    return this.notifications.unreadCount(user.id);
  }

  /** Marca una notificación propia como leída. Lanza 404 si no existe o es de otro usuario. */
  @Post(':id/read')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Marcar una notificación como leída',
    description:
      '**Rol:** Superadmin, Administrador de la institución, Estudiante\n\nUna notificación ajena responde 404, no 403.',
  })
  @ApiNoContentResponse({ description: 'Quedó leída (también si ya lo estaba).' })
  @ApiParam({ name: 'id', description: 'Id de la notificación.', format: 'uuid' })
  @ApiErrorResponses({ 404: 'No existe o no es tuya.' })
  markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.notifications.markRead(user.id, id);
  }
}
