import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorCode, type ApiErrorBody, type Role } from '@nexoedu/shared';
import { RequestContext } from '../context/request-context';
import { ROLES_KEY } from '../decorators/roles.decorator';

/** Aplica las listas de roles después de que JwtAuthGuard resuelve la identidad. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  /** Autoriza si la ruta admite el rol actual. Lanza 403 cuando la lista excluye al usuario. */
  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<readonly Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles) return true;

    const { user, correlationId } = RequestContext.get();
    if (user && roles.includes(user.role)) return true;

    const body: ApiErrorBody = {
      statusCode: 403,
      code: ErrorCode.FORBIDDEN,
      message: 'No tienes permiso para acceder a este recurso.',
      correlationId,
    };
    throw new ForbiddenException(body);
  }
}
