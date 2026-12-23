import { AsyncLocalStorage } from 'node:async_hooks';
import type { Role } from '@nexoedu/shared';

/** Datos aislados que acompañan una petición durante su ejecución asíncrona. */
export interface RequestContextData {
  correlationId: string;
  ip: string;
  user?: { id: string; role: Role; tenantId: string | null; sessionId: string };
  tenant?: {
    id: string;
    schemaName: string;
    accessMode: 'NORMAL' | 'CONTEXTUAL_ACCESS';
  };
}

const storage = new AsyncLocalStorage<RequestContextData>();

/** Acceso al contexto aislado de la petición actual. */
export const RequestContext = {
  /**
   * Devuelve el contexto actual o `undefined` si no hay petición. Es para el log, que
   * también escribe fuera de una petición (arranque, cron, colas) y no puede fallar.
   */
  find(): RequestContextData | undefined {
    return storage.getStore();
  },

  /** Devuelve el contexto de la petición actual o lanza si no existe. */
  get(): RequestContextData {
    const context = storage.getStore();
    if (!context) {
      throw new Error('No hay un contexto de petición activo.');
    }
    return context;
  },

  /** Devuelve el colegio actual o lanza si todavía no se resolvió. */
  getTenantOrThrow(): NonNullable<RequestContextData['tenant']> {
    const tenant = this.get().tenant;
    if (!tenant) {
      throw new Error('La petición no tiene un colegio asociado.');
    }
    return tenant;
  },

  /** Devuelve el usuario actual o lanza si la petición no está autenticada. */
  getUserOrThrow(): NonNullable<RequestContextData['user']> {
    const user = this.get().user;
    if (!user) {
      throw new Error('La petición no tiene un usuario autenticado.');
    }
    return user;
  },
};

/** Ejecuta una operación dentro del contexto de una petición. */
export function runWithRequestContext<T>(context: RequestContextData, callback: () => T): T {
  return storage.run(context, callback);
}
