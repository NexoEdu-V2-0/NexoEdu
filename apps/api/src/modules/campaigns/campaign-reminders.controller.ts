import { Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
  ApiParam,
} from '@nestjs/swagger';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
import { CampaignOrigin, Role, type CampaignReminderResponse } from '@nexoedu/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { CampaignRemindersService } from './campaign-reminders.service';

/** Conteos de la solicitud de recordatorio. */
class CampaignReminderDto implements CampaignReminderResponse {
  @ApiProperty({ type: 'integer', minimum: 0 })
  notified!: number;

  @ApiProperty({ type: 'integer', minimum: 0 })
  emailsQueued!: number;

  @ApiProperty({ type: 'integer', minimum: 0 })
  skippedPendingActivation!: number;
}

/** Recordatorios manuales de campañas institucionales y distritales. */
@ApiTags('Recordatorios de campañas')
@ApiBearerAuth()
@ApiErrorResponses({
  403: 'Tu rol no tiene permiso para esta acción.',
  409: 'Ya se envió un recordatorio en las últimas 24 horas.',
})
@Controller('campaigns')
export class CampaignRemindersController {
  constructor(private readonly reminders: CampaignRemindersService) {}

  /** Envía un recordatorio a los pendientes de una campaña de su colegio. */
  @Post('INSTITUTIONAL/:id/remind')
  @HttpCode(200)
  @Roles(Role.INSTITUTION_ADMIN)
  @TenantScoped()
  @ApiOperation({
    summary: 'Enviar un recordatorio de una campaña de la institución',
    description:
      '**Rol:** Administrador de la institución\n\nAvisa a quienes aún no actualizan y tienen la cuenta activa. Máximo un envío cada 24 horas por campaña.',
  })
  @ApiOkResponse({ type: CampaignReminderDto })
  @ApiParam({ name: 'id', description: 'Id de la campaña.', format: 'uuid' })
  @ApiErrorResponses({ 404: 'La campaña no existe en esta institución.' })
  institutional(@Param('id', ParseUUIDPipe) id: string): Promise<CampaignReminderResponse> {
    return this.reminders.remind(CampaignOrigin.INSTITUTIONAL, id);
  }

  /** Envía un recordatorio a los pendientes de los colegios de una distrital. */
  @Post('DISTRICT/:id/remind')
  @HttpCode(200)
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({
    summary: 'Enviar un recordatorio de una campaña distrital',
    description:
      '**Rol:** Superadmin\n\nAvisa a quienes aún no actualizan y tienen la cuenta activa. Máximo un envío cada 24 horas por campaña.',
  })
  @ApiOkResponse({ type: CampaignReminderDto })
  @ApiParam({ name: 'id', description: 'Id de la campaña distrital.', format: 'uuid' })
  @ApiErrorResponses({ 404: 'La campaña distrital no existe.' })
  district(@Param('id', ParseUUIDPipe) id: string): Promise<CampaignReminderResponse> {
    return this.reminders.remind(CampaignOrigin.DISTRICT, id);
  }
}
