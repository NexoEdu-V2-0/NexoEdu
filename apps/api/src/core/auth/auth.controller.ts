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
  ApiCookieAuth,
  ApiHeader,
  ApiGoneResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { ActivationInfoResponse, LoginResponse, SessionUser } from '@nexoedu/shared';
import type { Request, Response } from 'express';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { AllowWithoutConsent } from '../../common/decorators/allow-without-consent.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { LoginThrottle, SensitiveThrottle } from '../../common/throttle/throttle.decorators';
import { refreshCookieName, refreshCookieOptions } from '../../config/cookie';
import { ActivationService } from './activation.service';
import { ActivateAccountDto, ActivationInfoDto } from './dto/activation.dto';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { LoginResponseDto, SessionUserDto } from './dto/session.dto';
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
  ) {}

  /** Devuelve la identidad y pone la cookie de renovación. Lanza 401 para credenciales inválidas. */
  @Public()
  @Post('auth/login')
  @HttpCode(200)
  @LoginThrottle()
  @ApiOperation({ summary: 'Iniciar sesión' })
  @ApiOkResponse({ type: LoginResponseDto, headers: cookieHeader })
  @ApiUnauthorizedResponse({ description: 'Correo o contraseña incorrectos.' })
  @ApiTooManyRequestsResponse({ description: 'Demasiados intentos de inicio de sesión.' })
  async login(
    @Body() input: LoginDto,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    const session = await this.auth.login(input, userAgent);
    return this.sendSession(res, session);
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
