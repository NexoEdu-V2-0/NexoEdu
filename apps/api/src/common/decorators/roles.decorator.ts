import { SetMetadata } from '@nestjs/common';
import type { Role } from '@nexoedu/shared';

/** Clave de los roles autorizados en un controlador o método. */
export const ROLES_KEY = 'nexoedu:roles';

/** Restringe el acceso a cualquiera de los roles indicados. El método puede fijar su propia lista. */
export function Roles(...roles: Role[]) {
  return SetMetadata(ROLES_KEY, roles);
}
