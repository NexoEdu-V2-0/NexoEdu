import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { TokenService } from '../../core/auth/token.service';
import { RequestContext } from '../context/request-context';
import { PUBLIC_KEY } from '../decorators/public.decorator';

/** Hace privadas las rutas HTTP por defecto y carga la identidad de un JWT válido. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
  ) {}

  /** Autoriza la ruta pública o valida su bearer. Lanza 401 si la sesión es inválida. */
  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const { headers } = context.switchToHttp().getRequest<Request>();
    const { sub, sid, role, tid } = this.tokens.verifyAuthorization(headers.authorization);
    RequestContext.get().user = { id: sub, sessionId: sid, role, tenantId: tid };
    return true;
  }
}
