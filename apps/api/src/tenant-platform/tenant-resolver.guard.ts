import { randomUUID } from 'node:crypto';
import {
  ForbiddenException,
  Injectable,
  Logger,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  AuditAction,
  CONTEXTUAL_ACCESS_HEADER,
  ErrorCode,
  Role,
  type ApiErrorBody,
} from '@nexoedu/shared';
import { isUUID } from 'class-validator';
import type { Request } from 'express';
import { RequestContext, type RequestContextData } from '../common/context/request-context';
import { NO_CONTEXTUAL_ACCESS_KEY } from '../common/decorators/no-contextual-access.decorator';
import { TENANT_SCOPED_KEY } from '../common/decorators/tenant-scoped.decorator';
import { AuditService } from '../core/audit/audit.service';
import { canUseContextualAccess } from '../core/contextual-access/contextual-access.rules';
import { ContextualAccessService } from '../core/contextual-access/contextual-access.service';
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
    private readonly contextualAccess: ContextualAccessService,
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
      if (context.user?.role === Role.SUPER_ADMIN) {
        // La cabecera solo se mira para el superadmin: para los demás roles se ignora
        // y el colegio sigue saliendo de la membresía.
        const request = execution.switchToHttp().getRequest<Request>();
        const header = request.headers[CONTEXTUAL_ACCESS_HEADER];
        if (header !== undefined) {
          // RolesGuard ya cierra estas rutas; se repite aquí por si algún día una
          // admite al superadmin por su rol.
          const blocked = !!this.reflector.getAllAndOverride<boolean>(NO_CONTEXTUAL_ACCESS_KEY, [
            execution.getHandler(),
            execution.getClass(),
          ]);
          if (await this.enterContextualAccess(context, request, header, blocked)) return true;
        }
      } else if (context.user) {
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
    // Si sí mandó la cabecera, el intento ya quedó registrado arriba.
    if (context?.user && context.user.role !== Role.SUPER_ADMIN) {
      try {
        await this.audit.log({ action: 'CROSS_TENANT_DENIED' });
      } catch {
        this.logger.warn(`Falló la auditoría de acceso denegado (${context.correlationId}).`);
      }
      await this.alerts.recordSecurityEvent('CROSS_TENANT_DENIED');
    }

    throw this.denied(context);
  }

  /**
   * Llena el colegio del contexto si el superadmin tiene una sesión vigente para el
   * que pide la cabecera. Solo lectura; ante cualquier duda, devuelve false.
   * @throws el error de la auditoría si la consulta no se pudo registrar.
   */
  private async enterContextualAccess(
    context: RequestContextData,
    request: Request,
    header: string | string[],
    blocked: boolean,
  ): Promise<boolean> {
    const tenantId = typeof header === 'string' && isUUID(header) ? header : null;
    if (context.user && tenantId && !blocked && canUseContextualAccess(request.method)) {
      const tenant = await this.contextualAccess.findActiveTenant(context.user.id, tenantId);
      if (tenant) {
        context.tenant = { ...tenant, accessMode: 'CONTEXTUAL_ACCESS' };
        await this.auditContextualRequest(context, request);
        return true;
      }
    }
    // Queda el rastro del intento, pero sin alerta: una pantalla abierta cuando la
    // sesión vence dispara varias peticiones seguidas y no es un ataque.
    try {
      await this.audit.log({ action: 'CROSS_TENANT_DENIED', tenantId });
    } catch {
      this.logger.warn(`Falló la auditoría de acceso denegado (${context.correlationId}).`);
    }
    return false;
  }

  /**
   * Deja rastro de cada consulta en modo soporte. Se guarda el patrón de la ruta
   * (`/students/:id`) y no la URL: los ids y las búsquedas pueden ser datos personales.
   * @throws si no se pudo guardar; sin rastro no hay acceso, así que se quita el colegio.
   */
  private async auditContextualRequest(
    context: RequestContextData,
    request: Request,
  ): Promise<void> {
    try {
      const route = (request.route as { path?: unknown } | undefined)?.path;
      if (typeof route !== 'string') throw new Error('Petición sin patrón de ruta');
      await this.audit.log({
        action: AuditAction.CONTEXTUAL_ACCESS_REQUEST,
        metadata: { method: request.method, route },
      });
    } catch (error) {
      context.tenant = undefined;
      this.logger.warn(`Falló la auditoría del acceso contextual (${context.correlationId}).`);
      throw error;
    }
  }

  /** El 403 común de las rutas de colegio. */
  private denied(context: RequestContextData | undefined): ForbiddenException {
    const body: ApiErrorBody = {
      statusCode: 403,
      code: ErrorCode.FORBIDDEN,
      message: 'No tienes acceso a la institución de esta operación.',
      correlationId: context?.correlationId ?? randomUUID(),
    };
    return new ForbiddenException(body);
  }
}
