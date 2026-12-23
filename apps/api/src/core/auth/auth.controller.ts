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
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiExtraModels,
  ApiHeader,
  ApiGoneResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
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
  @ApiOperation({ summary: 'Iniciar sesión' })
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
  @ApiUnauthorizedResponse({ description: 'Correo o contraseña incorrectos.' })
  @ApiTooManyRequestsResponse({ description: 'Demasiados intentos de inicio de sesión.' })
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
  @ApiOperation({ summary: 'Completar el inicio de sesión con el código de verificación' })
  @ApiOkResponse({ type: LoginResponseDto, headers: cookieHeader })
  @ApiUnauthorizedResponse({
    description:
      'El mfaToken no es válido o venció (UNAUTHORIZED), o el código no sirve (MFA_CODE_INVALID).',
  })
  @ApiTooManyRequestsResponse({ description: 'Demasiados intentos.' })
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
  @ApiOperation({ summary: 'Configurar la verificación en dos pasos' })
  @ApiHeader({ name: 'Authorization', description: 'Bearer con el token de acceso.' })
  @ApiOkResponse({ type: MfaSetupResponseDto })
  @ApiBadRequestResponse({ description: 'La contraseña actual es incorrecta.' })
  @ApiUnauthorizedResponse({ description: 'La sesión no es válida.' })
  @ApiConflictResponse({ description: 'La verificación en dos pasos ya está activa.' })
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
  @ApiOperation({ summary: 'Activar la verificación en dos pasos' })
  @ApiHeader({ name: 'Authorization', description: 'Bearer con el token de acceso.' })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: 'El código no es válido.' })
  @ApiUnauthorizedResponse({ description: 'La sesión no es válida.' })
  @ApiConflictResponse({ description: 'No hay configuración pendiente o el MFA ya está activo.' })
  verifyMfa(@CurrentUser() user: AuthenticatedUser, @Body() input: MfaVerifyDto): Promise<void> {
    return this.mfa.verify(user, input.code);
  }

  /** Consulta una invitación sin consumirla. Lanza 410 si dejó de ser válida. */
  @Public()
  @SensitiveThrottle()
  @Get('auth/activation/:token')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Consultar la invitación de activación' })
  @ApiOkResponse({ type: ActivationInfoDto })
  @ApiGoneResponse({ description: 'La invitación ya no es válida.' })
  inspectActivation(@Param('token') token: string): Promise<ActivationInfoResponse> {
    return this.activation.inspect(token);
  }

  /** Activa la cuenta y entrega la sesión con su cookie de renovación. */
  @Public()
  @SensitiveThrottle()
  @Post('auth/activate')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Activar la cuenta invitada' })
  @ApiOkResponse({ type: LoginResponseDto, headers: cookieHeader })
  @ApiGoneResponse({ description: 'La invitación ya no es válida.' })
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
  @ApiOperation({ summary: 'Solicitar un enlace para restablecer la contraseña' })
  @ApiAcceptedResponse({ type: ForgotPasswordResponseDto })
  @ApiTooManyRequestsResponse({ description: 'Demasiadas solicitudes de restablecimiento.' })
  forgotPassword(@Body() input: ForgotPasswordDto): ForgotPasswordResponse {
    return this.passwords.requestReset(input.email);
  }

  /** Restablece la contraseña desde un enlace y cierra todas las sesiones anteriores. */
  @Public()
  @SensitiveThrottle()
  @Post('auth/reset-password')
  @HttpCode(204)
  @ApiOperation({ summary: 'Restablecer la contraseña con un enlace' })
  @ApiNoContentResponse()
  @ApiGoneResponse({ description: 'El enlace no es válido o ya venció.' })
  @ApiBadRequestResponse({ description: 'La nueva contraseña no cumple la política.' })
  resetPassword(@Body() input: ResetPasswordDto): Promise<void> {
    return this.passwords.reset(input);
  }

  /** Cambia la contraseña y conserva la sesión autenticada actual. */
  @Post('auth/change-password')
  @HttpCode(204)
  @ApiOperation({ summary: 'Cambiar la contraseña de la cuenta autenticada' })
  @ApiHeader({ name: 'Authorization', description: 'Bearer con el token de acceso.' })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({
    description: 'La contraseña actual es incorrecta o la nueva no cumple la política.',
  })
  @ApiUnauthorizedResponse({ description: 'La sesión no es válida.' })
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
  @ApiOperation({ summary: 'Renovar sesión' })
  @ApiCookieAuth(refreshCookieName)
  @ApiOkResponse({ type: LoginResponseDto, headers: cookieHeader })
  @ApiUnauthorizedResponse({ description: 'La sesión no es válida.' })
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
  @ApiOperation({ summary: 'Cerrar sesión' })
  @ApiHeader({ name: 'Authorization', description: 'Bearer con el token de acceso.' })
  @ApiNoContentResponse({ headers: cookieHeader })
  @ApiUnauthorizedResponse({ description: 'La sesión no es válida.' })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(user);
    res.clearCookie(refreshCookieName, refreshCookieOptions(this.tokens.config.cookieSecure));
  }

  /** Devuelve la identidad actual. Lanza 401 si la sesión ya no tiene acceso. */
  @Get('me')
  @ApiOperation({ summary: 'Consultar la sesión actual' })
  @ApiHeader({ name: 'Authorization', description: 'Bearer con el token de acceso.' })
  @ApiOkResponse({ type: SessionUserDto })
  @ApiUnauthorizedResponse({ description: 'La sesión no es válida.' })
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
