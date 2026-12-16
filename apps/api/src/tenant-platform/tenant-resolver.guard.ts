import { randomUUID } from 'node:crypto';
import {
  ForbiddenException,
  Injectable,
  Logger,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorCode, Role, type ApiErrorBody } from '@nexoedu/shared';
import { RequestContext, type RequestContextData } from '../common/context/request-context';
import { TENANT_SCOPED_KEY } from '../common/decorators/tenant-scoped.decorator';
import { AuditService } from '../core/audit/audit.service';
import { AlertService } from '../infrastructure/alerts/alert.service';
import { TenantContextService } from './tenant-context.service';

/** Resuelve el contexto de colegio en las rutas marcadas con `@TenantScoped()`. */
@Injectable()
export class TenantGuard implements CanActivate {
  private readonly logger = new Logger(TenantGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly tenants: TenantContextService,
    private readonly audit: AuditService,
    private readonly alerts: AlertService,
  ) {}

  /** Deja pasar rutas sin alcance de colegio y lanza 403 si no puede resolver una ruta acotada. */
  async canActivate(execution: ExecutionContext): Promise<boolean> {
    const scoped = this.reflector.getAllAndOverride<boolean>(TENANT_SCOPED_KEY, [
      execution.getHandler(),
      execution.getClass(),
    ]);
    if (!scoped) return true;

    let context: RequestContextData | undefined;
    try {
      context = RequestContext.get();
      if (context.user) {
        const tenant = await this.tenants.resolve(context.user);
        if (tenant) {
          context.tenant = tenant;
          return true;
        }
      }
    } catch {
      // Si Core no responde, la ruta protegida debe seguir cerrada.
    }

    // Solo auditamos cuando alguien con colegio intenta entrar a uno que ya no es suyo
    // (membresía o colegio inactivo, o una sesión vieja). El superadmin sin acceso
    // contextual no es un cruce de colegios: se le niega igual, pero no llena la auditoría.
    if (context?.user && context.user.role !== Role.SUPER_ADMIN) {
      try {
        await this.audit.log({ action: 'CROSS_TENANT_DENIED' });
      } catch {
        this.logger.warn(`Falló la auditoría de acceso denegado (${context.correlationId}).`);
      }
      await this.alerts.recordSecurityEvent('CROSS_TENANT_DENIED');
    }

    const body: ApiErrorBody = {
      statusCode: 403,
      code: ErrorCode.FORBIDDEN,
      message: 'No tienes acceso al colegio de esta operación.',
      correlationId: context?.correlationId ?? randomUUID(),
    };
    throw new ForbiddenException(body);
  }
}
