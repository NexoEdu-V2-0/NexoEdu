import { Body, Controller, Get, Header, Headers, Post, Put } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
import { Role } from '@nexoedu/shared';
import { AllowWithoutConsent } from '../../common/decorators/allow-without-consent.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScoped } from '../../common/decorators/tenant-scoped.decorator';
import { ConsentsService } from './consents.service';
import {
  ConsentDto,
  ConsentStatusDto,
  CurrentConsentPolicyDto,
  UpdateConsentPolicyDto,
} from './dto/consent.dto';

/** Expone el consentimiento y las políticas del colegio autenticado. */
@ApiTags('Consentimiento')
@ApiBearerAuth()
@ApiErrorResponses({ 403: 'Tu rol no tiene permiso para esta acción.' })
@TenantScoped()
@AllowWithoutConsent()
@Controller('consents')
export class ConsentsController {
  constructor(private readonly consents: ConsentsService) {}

  /** Devuelve la política vigente. Lanza 404 si aún no se publicó. */
  @Get('current-policy')
  @Roles(Role.STUDENT, Role.INSTITUTION_ADMIN)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Consultar la política vigente de la institución',
    description:
      '**Rol:** Estudiante, Administrador de la institución\n\nSe puede consultar sin haber aceptado la política.',
  })
  @ApiOkResponse({ type: CurrentConsentPolicyDto })
  @ApiErrorResponses({ 404: 'La institución todavía no ha publicado una política.' })
  currentPolicy(): Promise<CurrentConsentPolicyDto> {
    return this.consents.currentPolicy();
  }

  /** Publica el texto recibido como una versión nueva de la política. */
  @Put('policy')
  @Roles(Role.INSTITUTION_ADMIN)
  @ApiOperation({
    summary: 'Publicar una nueva versión de la política de la institución',
    description:
      '**Rol:** Administrador de la institución\n\nLos estudiantes deben aceptar la versión nueva. Queda auditado.',
  })
  @ApiOkResponse({ type: CurrentConsentPolicyDto })
  publish(@Body() input: UpdateConsentPolicyDto): Promise<CurrentConsentPolicyDto> {
    return this.consents.publish(input.content);
  }

  /** Devuelve el estado propio. Lanza 404 si la cuenta no tiene perfil de estudiante. */
  @Get('me')
  @Roles(Role.STUDENT)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Consultar mi estado de consentimiento',
    description: '**Rol:** Estudiante\n\nEn un menor solo cuenta la autorización del acudiente.',
  })
  @ApiOkResponse({ type: ConsentStatusDto })
  @ApiErrorResponses({ 404: 'No tienes un perfil de estudiante.' })
  status(): Promise<ConsentStatusDto> {
    return this.consents.status();
  }

  /** Registra la aceptación con los datos exigidos según la edad. */
  @Post()
  @Roles(Role.STUDENT)
  @ApiOperation({
    summary: 'Registrar la aceptación de la política vigente',
    description:
      '**Rol:** Estudiante\n\nUn menor requiere los datos del acudiente; un mayor de edad autoriza él mismo. Queda auditado.',
  })
  @ApiCreatedResponse({ type: ConsentStatusDto })
  @ApiErrorResponses({
    400: 'Quien autoriza no corresponde a la edad del estudiante o algún dato no es válido.',
    404: 'No hay política publicada o no tienes un perfil de estudiante.',
  })
  accept(
    @Body() input: ConsentDto,
    @Headers('user-agent') userAgent?: string,
  ): Promise<ConsentStatusDto> {
    return this.consents.accept(input, userAgent);
  }
}
