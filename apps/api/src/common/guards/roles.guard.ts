import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CONTEXTUAL_ACCESS_HEADER, ErrorCode, type ApiErrorBody, type Role } from '@nexoedu/shared';
import type { Request } from 'express';
import { RequestContext } from '../context/request-context';
import { NO_CONTEXTUAL_ACCESS_KEY } from '../decorators/no-contextual-access.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { TENANT_SCOPED_KEY } from '../decorators/tenant-scoped.decorator';
import { allowsContextualSuperAdmin } from './contextual-access-role.rules';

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
    if (user && this.isContextualRead(context, roles, user.role)) return true;

    const body: ApiErrorBody = {
      statusCode: 403,
      code: ErrorCode.FORBIDDEN,
      message: 'No tienes permiso para acceder a este recurso.',
      correlationId,
    };
    throw new ForbiddenException(body);
  }

  /** Superadmin leyendo una ruta de colegio en modo soporte (HU-21). */
  private isContextualRead(
    context: ExecutionContext,
    routeRoles: readonly Role[],
    userRole: Role,
  ): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    return allowsContextualSuperAdmin({
      routeRoles,
      userRole,
      method: request.method,
      hasContextualHeader: request.headers[CONTEXTUAL_ACCESS_HEADER] !== undefined,
      isTenantScoped: this.hasFlag(context, TENANT_SCOPED_KEY),
      blocksContextualAccess: this.hasFlag(context, NO_CONTEXTUAL_ACCESS_KEY),
    });
  }

  /** Indica si la ruta o su controlador tienen la marca. */
  private hasFlag(context: ExecutionContext, key: string): boolean {
    return !!this.reflector.getAllAndOverride<boolean>(key, [
      context.getHandler(),
      context.getClass(),
    ]);
  }
}
