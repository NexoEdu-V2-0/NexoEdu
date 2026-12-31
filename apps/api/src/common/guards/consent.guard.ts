import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorCode, Role } from '@nexoedu/shared';
import { ConsentsService } from '../../modules/consents/consents.service';
import { TenantContextService } from '../../tenant-platform/tenant-context.service';
import { RequestContext, runWithRequestContext } from '../context/request-context';
import { ALLOW_WITHOUT_CONSENT_KEY } from '../decorators/allow-without-consent.decorator';

/** Exige una aceptación vigente en las rutas de estudiantes que la requieren. */
@Injectable()
export class ConsentGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenants: TenantContextService,
    private readonly consents: ConsentsService,
  ) {}

  /** Devuelve true para peticiones permitidas o lanza 403 si falta consentimiento. */
  async canActivate(execution: ExecutionContext): Promise<boolean> {
    const context = RequestContext.get();
    if (context.user?.role !== Role.STUDENT) return true;
    if (
      this.reflector.getAllAndOverride(ALLOW_WITHOUT_CONSENT_KEY, [
        execution.getHandler(),
        execution.getClass(),
      ])
    )
      return true;

    const tenant = context.tenant ?? (await this.tenants.resolve(context.user));
    if (!tenant) throw new ForbiddenException();
    const { id } = context.user;
    const mustConsent = await runWithRequestContext({ ...context, tenant }, () =>
      this.consents.mustConsent(id),
    );
    if (mustConsent) {
      throw new ForbiddenException({
        code: ErrorCode.CONSENT_REQUIRED,
        message: 'Debes aceptar la política vigente de la institución.',
      });
    }
    return true;
  }
}
