import { Role } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import {
  allowsContextualSuperAdmin,
  type ContextualRoleCheck,
} from './contextual-access-role.rules';

const allowed: ContextualRoleCheck = {
  routeRoles: [Role.INSTITUTION_ADMIN],
  userRole: Role.SUPER_ADMIN,
  method: 'GET',
  hasContextualHeader: true,
  isTenantScoped: true,
  blocksContextualAccess: false,
};

describe('allowsContextualSuperAdmin', () => {
  it('deja pasar la lectura de colegio con la cabecera', () => {
    expect(allowsContextualSuperAdmin(allowed)).toBe(true);
  });

  it.each<[string, Partial<ContextualRoleCheck>]>([
    ['otro rol', { userRole: Role.STUDENT }],
    ['una ruta solo de estudiantes', { routeRoles: [Role.STUDENT] }],
    ['sin la cabecera', { hasContextualHeader: false }],
    ['una ruta sin alcance de colegio', { isTenantScoped: false }],
    ['una escritura', { method: 'PATCH' }],
    ['una ruta con @NoContextualAccess()', { blocksContextualAccess: true }],
  ])('niega con %s', (_case, change) => {
    expect(allowsContextualSuperAdmin({ ...allowed, ...change })).toBe(false);
  });
});
