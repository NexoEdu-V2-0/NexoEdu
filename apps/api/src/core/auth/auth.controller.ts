import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiCookieAuth,
  ApiExtraModels,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import {
  Role,
  type ActivationInfoResponse,
  type ForgotPasswordResponse,
  type LoginResponse,
  type LoginResult,
  type MfaSetupResponse,
  type SessionUser,
} from '@nexoedu/shared';
import type { Request, Response } from 'express';
import { ApiErrorResponses } from '../../common/decorators/api-error-responses.decorator';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { AllowWithoutConsent } from '../../common/decorators/allow-without-consent.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { LoginThrottle, SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import { refreshCookieName, refreshCookieOptions } from '../../config/cookie';
import { ActivationService } from './activation.service';
import { ActivateAccountDto, ActivationInfoDto } from './dto/activation.dto';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { LoginMfaDto, MfaSetupDto, MfaSetupResponseDto, MfaVerifyDto } from './dto/mfa.dto';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  ForgotPasswordResponseDto,
  ResetPasswordDto,
} from './dto/password.dto';
import { PasswordService } from './password.service';
import { LoginResponseDto, MfaChallengeResponseDto, SessionUserDto } from './dto/session.dto';
import { MfaService } from './mfa.service';
import { TokenService } from './token.service';

const cookieHeader = {
  'Set-Cookie': {
    description: 'nx_refresh con HttpOnly, SameSite=Strict, Path=/ y Secure en HTTPS.',
    schema: { type: 'string' },
  },
};

/** Expone el inicio, la renovación, el cierre y la consulta de la sesión. */
@AllowWithoutConsent()
@ApiTags('Autenticación')
@Controller()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
    private readonly activation: ActivationService,
    private readonly passwords: PasswordService,
    private readonly mfa: MfaService,
  ) {}

  /** Devuelve la identidad y pone la cookie de renovación. Lanza 401 para credenciales inválidas. */
  @Public()
  @Post('auth/login')
  @HttpCode(200)
  @LoginThrottle()
  @ApiOperation({
    summary: 'Iniciar sesión',
    description:
      '**Rol:** Pública\n\nUn superadmin con verificación en dos pasos activa recibe un `mfaToken` en vez de la sesión. Un estudiante retirado que escribe bien su contraseña recibe 401 `ACCOUNT_WITHDRAWN`. El límite de intentos se cuenta por IP y correo (5 por minuto por defecto).',
  })
  @ApiExtraModels(LoginResponseDto, MfaChallengeResponseDto)
  @ApiOkResponse({
    description:
      'La sesión con su cookie, o el reto de MFA (sin cookie) si es un superadmin con MFA activo.',
    schema: {
      oneOf: [
        { $ref: getSchemaPath(LoginResponseDto) },
        { $ref: getSchemaPath(MfaChallengeResponseDto) },
      ],
    },
    headers: cookieHeader,
  })
  @ApiErrorResponses(
    { 401: 'Correo o contraseña incorrectos.', 429: 'Demasiados intentos de inicio de sesión.' },
    { auth: false, throttle: true },
  )
  async login(
    @Body() input: LoginDto,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResult> {
    const result = await this.auth.login(input, userAgent);
    if ('mfaRequired' in result) return result;
    return this.sendSession(res, result);
  }

  /** Completa el login con el código del celular. */
  @Public()
  @SensitiveThrottle()
  @Post('auth/login/mfa')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Completar el inicio de sesión con el código de verificación',
    description:
      '**Rol:** Pública\n\nCambia el `mfaToken` y el código por la sesión. Con 5 códigos errados de la misma cuenta en 15 minutos responde 429 sin revisar el código.',
  })
  @ApiOkResponse({ type: LoginResponseDto, headers: cookieHeader })
  @ApiErrorResponses(
    {
      401: 'El mfaToken no es válido o venció (UNAUTHORIZED), o el código no sirve (MFA_CODE_INVALID).',
      429: 'Demasiados intentos.',
    },
    { auth: false, throttle: true },
  )
  async loginMfa(
    @Body() input: LoginMfaDto,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    return this.sendSession(res, await this.auth.loginWithMfa(input, userAgent));
  }

  /** Genera el secreto del superadmin; el MFA no queda activo hasta verificarlo. */
  @Roles(Role.SUPER_ADMIN)
  @SensitiveThrottle()
  @Post('auth/mfa/setup')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Configurar la verificación en dos pasos',
    description:
      '**Rol:** Superadmin\n\nPide la contraseña actual y genera un secreto nuevo, que reemplaza a uno sin verificar. No queda activa hasta verificar el primer código.',
  })
  @ApiBearerAuth()
  @ApiOkResponse({ type: MfaSetupResponseDto })
  @ApiErrorResponses(
    {
      400: 'La contraseña actual es incorrecta.',
      401: 'La sesión no es válida.',
      403: 'Tu rol no tiene permiso para esta acción.',
      409: 'La verificación en dos pasos ya está activa.',
    },
    { throttle: true },
  )
  setupMfa(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: MfaSetupDto,
  ): Promise<MfaSetupResponse> {
    return this.mfa.setup(user, input.currentPassword);
  }

  /** Activa el MFA con el primer código de la app de autenticación. */
  @Roles(Role.SUPER_ADMIN)
  @SensitiveThrottle()
  @Post('auth/mfa/verify')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Activar la verificación en dos pasos',
    description:
      '**Rol:** Superadmin\n\nSe activa con el primer código de la app de autenticación y queda auditada. Un código errado responde 400, no 401.',
  })
  @ApiBearerAuth()
  @ApiNoContentResponse()
  @ApiErrorResponses(
    {
      400: 'El código no es válido.',
      401: 'La sesión no es válida.',
      403: 'Tu rol no tiene permiso para esta acción.',
      409: 'No hay configuración pendiente o el MFA ya está activo.',
    },
    { throttle: true },
  )
  verifyMfa(@CurrentUser() user: AuthenticatedUser, @Body() input: MfaVerifyDto): Promise<void> {
    return this.mfa.verify(user, input.code);
  }

  /** Consulta una invitación sin consumirla. Lanza 410 si dejó de ser válida. */
  @Public()
  @SensitiveThrottle()
  @Get('auth/activation/:token')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Consultar la invitación de activación',
    description:
      '**Rol:** Pública\n\nConsulta la invitación sin consumirla e indica si se necesita la autorización del acudiente.',
  })
  @ApiOkResponse({ type: ActivationInfoDto })
  @ApiParam({ name: 'token', description: 'Token del enlace de invitación.' })
  @ApiErrorResponses({ 410: 'La invitación ya no es válida.' }, { auth: false, throttle: true })
  inspectActivation(@Param('token') token: string): Promise<ActivationInfoResponse> {
    return this.activation.inspect(token);
  }

  /** Activa la cuenta y entrega la sesión con su cookie de renovación. */
  @Public()
  @SensitiveThrottle()
  @Post('auth/activate')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Activar la cuenta invitada',
    description:
      '**Rol:** Pública\n\nDefine la contraseña, activa la cuenta una sola vez y abre la sesión.',
  })
  @ApiOkResponse({ type: LoginResponseDto, headers: cookieHeader })
  @ApiErrorResponses(
    { 400: 'La contraseña no cumple la política.', 410: 'La invitación ya no es válida.' },
    { auth: false, throttle: true },
  )
  async activate(
    @Body() input: ActivateAccountDto,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    return this.sendSession(res, await this.activation.activate(input, userAgent));
  }

  /** Acepta la solicitud con la misma respuesta para cualquier correo válido. */
  @Public()
  @SensitiveThrottle()
  @Post('auth/forgot-password')
  @HttpCode(202)
  @ApiOperation({
    summary: 'Solicitar un enlace para restablecer la contraseña',
    description:
      '**Rol:** Pública\n\nResponde lo mismo exista o no el correo, incluso si el envío falla.',
  })
  @ApiAcceptedResponse({ type: ForgotPasswordResponseDto })
  @ApiErrorResponses(
    { 429: 'Demasiadas solicitudes de restablecimiento.' },
    { auth: false, throttle: true },
  )
  forgotPassword(@Body() input: ForgotPasswordDto): ForgotPasswordResponse {
    return this.passwords.requestReset(input.email);
  }

  /** Restablece la contraseña desde un enlace y cierra todas las sesiones anteriores. */
  @Public()
  @SensitiveThrottle()
  @Post('auth/reset-password')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Restablecer la contraseña con un enlace',
    description:
      '**Rol:** Pública\n\nEl enlace es de un solo uso y al restablecer se cierran todas las sesiones de la cuenta.',
  })
  @ApiNoContentResponse()
  @ApiErrorResponses(
    {
      400: 'La nueva contraseña no cumple la política.',
      410: 'El enlace no es válido o ya venció.',
    },
    { auth: false, throttle: true },
  )
  resetPassword(@Body() input: ResetPasswordDto): Promise<void> {
    return this.passwords.reset(input);
  }

  /** Cambia la contraseña y conserva la sesión autenticada actual. */
  @Post('auth/change-password')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Cambiar la contraseña de la cuenta autenticada',
    description:
      '**Rol:** Cualquier usuario con sesión\n\nConserva la sesión desde la que se pide el cambio y queda auditado.',
  })
  @ApiBearerAuth()
  @ApiNoContentResponse()
  @ApiErrorResponses({
    400: 'La contraseña actual es incorrecta o la nueva no cumple la política.',
    401: 'La sesión no es válida.',
  })
  changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: ChangePasswordDto,
  ): Promise<void> {
    return this.passwords.change(user, input);
  }

  /** Entrega un nuevo acceso y rota la cookie. Lanza 401 si la renovación falla. */
  @Public()
  @Post('auth/refresh')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Renovar sesión',
    description:
      '**Rol:** Pública\n\nNo usa Bearer: se identifica con la cookie `nx_refresh` y la cambia por una nueva. Reutilizar una cookie ya rotada queda auditado.',
  })
  @ApiCookieAuth(refreshCookieName)
  @ApiOkResponse({ type: LoginResponseDto, headers: cookieHeader })
  @ApiErrorResponses({ 401: 'La sesión no es válida.' }, { auth: false })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    const cookie: unknown = req.cookies?.[refreshCookieName];
    const session = await this.auth.refresh(
      typeof cookie === 'string' ? cookie : undefined,
      req.get('user-agent'),
    );
    return this.sendSession(res, session);
  }

  /** Revoca la familia autenticada y borra la cookie. Lanza 401 si el JWT es inválido. */
  @Post('auth/logout')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Cerrar sesión',
    description:
      '**Rol:** Cualquier usuario con sesión\n\nRevoca la sesión, borra la cookie `nx_refresh` y queda auditado.',
  })
  @ApiBearerAuth()
  @ApiNoContentResponse({ headers: cookieHeader })
  @ApiErrorResponses({ 401: 'La sesión no es válida.' })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(user);
    res.clearCookie(refreshCookieName, refreshCookieOptions(this.tokens.config.cookieSecure));
  }

  /** Devuelve la identidad actual. Lanza 401 si la sesión ya no tiene acceso. */
  @Get('me')
  @ApiOperation({
    summary: 'Consultar la sesión actual',
    description:
      '**Rol:** Cualquier usuario con sesión\n\n`displayName` solo tiene valor para el estudiante y `mfaEnabled` solo llega para el superadmin.',
  })
  @ApiBearerAuth()
  @ApiOkResponse({ type: SessionUserDto })
  @ApiErrorResponses({ 401: 'La sesión no es válida.' })
  me(@CurrentUser() user: AuthenticatedUser): Promise<SessionUser> {
    return this.auth.me(user);
  }

  private sendSession(
    res: Response,
    session: { response: LoginResponse; refreshToken: string; expiresAt: Date },
  ): LoginResponse {
    res.cookie(refreshCookieName, session.refreshToken, {
      ...refreshCookieOptions(this.tokens.config.cookieSecure),
      maxAge: Math.max(0, session.expiresAt.getTime() - Date.now()),
    });
    return session.response;
  }
}
