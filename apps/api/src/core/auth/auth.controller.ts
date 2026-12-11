import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Req,
  Res,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  ErrorCode,
  type ApiErrorBody,
  type LoginResponse,
  type SessionUser,
} from '@nexoedu/shared';
import type { Request, Response } from 'express';
import { RequestContext } from '../../common/context/request-context';
import { refreshCookieName, refreshCookieOptions } from '../../config/cookie';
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

// TODO(T1.2): usar únicamente el ValidationPipe y el filtro globales cuando lleguen.
const validateLogin = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  exceptionFactory: (errors) => {
    const body: ApiErrorBody = {
      statusCode: 400,
      code: ErrorCode.VALIDATION_FAILED,
      message: 'Revisa los datos enviados.',
      correlationId: RequestContext.get().correlationId,
      details: errors.flatMap(({ property, constraints }) =>
        Object.keys(constraints ?? {}).length
          ? [{ field: property, message: 'El campo no es válido.' }]
          : [],
      ),
    };
    return new BadRequestException(body);
  },
});

/** Expone el inicio, la renovación, el cierre y la consulta de la sesión. */
@ApiTags('Autenticación')
@Controller()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
  ) {}

  /** Devuelve la identidad y pone la cookie de renovación. Lanza 401 para credenciales inválidas. */
  @Post('auth/login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Iniciar sesión' })
  @ApiOkResponse({ type: LoginResponseDto, headers: cookieHeader })
  @ApiUnauthorizedResponse({ description: 'Correo o contraseña incorrectos.' })
  async login(
    @Body(validateLogin) input: LoginDto,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    const session = await this.auth.login(input, userAgent);
    return this.sendSession(res, session);
  }

  /** Entrega un nuevo acceso y rota la cookie. Lanza 401 si la renovación falla. */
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
    @Headers('authorization') authorization: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(authorization);
    res.clearCookie(refreshCookieName, refreshCookieOptions(this.tokens.config.cookieSecure));
  }

  /** Devuelve la identidad actual. Lanza 401 si la sesión ya no tiene acceso. */
  @Get('me')
  @ApiOperation({ summary: 'Consultar la sesión actual' })
  @ApiHeader({ name: 'Authorization', description: 'Bearer con el token de acceso.' })
  @ApiOkResponse({ type: SessionUserDto })
  @ApiUnauthorizedResponse({ description: 'La sesión no es válida.' })
  me(@Headers('authorization') authorization?: string): Promise<SessionUser> {
    return this.auth.me(authorization);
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
