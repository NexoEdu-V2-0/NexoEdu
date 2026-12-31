import { Body, Controller, Get, Header, Headers, Post, Put } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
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
@TenantScoped()
@AllowWithoutConsent()
@Controller('consents')
export class ConsentsController {
  constructor(private readonly consents: ConsentsService) {}

  /** Devuelve la política vigente. Lanza 404 si aún no se publicó. */
  @Get('current-policy')
  @Roles(Role.STUDENT, Role.INSTITUTION_ADMIN)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Consultar la política vigente de la institución' })
  @ApiOkResponse({ type: CurrentConsentPolicyDto })
  currentPolicy(): Promise<CurrentConsentPolicyDto> {
    return this.consents.currentPolicy();
  }

  /** Publica el texto recibido como una versión nueva de la política. */
  @Put('policy')
  @Roles(Role.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Publicar una nueva versión de la política de la institución' })
  @ApiOkResponse({ type: CurrentConsentPolicyDto })
  publish(@Body() input: UpdateConsentPolicyDto): Promise<CurrentConsentPolicyDto> {
    return this.consents.publish(input.content);
  }

  /** Devuelve el estado propio. Lanza 404 si la cuenta no tiene perfil de estudiante. */
  @Get('me')
  @Roles(Role.STUDENT)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Consultar mi estado de consentimiento' })
  @ApiOkResponse({ type: ConsentStatusDto })
  status(): Promise<ConsentStatusDto> {
    return this.consents.status();
  }

  /** Registra la aceptación con los datos exigidos según la edad. */
  @Post()
  @Roles(Role.STUDENT)
  @ApiOperation({ summary: 'Registrar la aceptación de la política vigente' })
  @ApiCreatedResponse({ type: ConsentStatusDto })
  accept(
    @Body() input: ConsentDto,
    @Headers('user-agent') userAgent?: string,
  ): Promise<ConsentStatusDto> {
    return this.consents.accept(input, userAgent);
  }
}
