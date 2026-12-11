import { Role } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import { canRoleSeePath, homePathForRole } from './navigation.rules';

describe('homePathForRole', () => {
  it('lleva a cada rol a su inicio (contratos §5)', () => {
    expect(homePathForRole(Role.SUPER_ADMIN)).toBe('/superadmin/schools');
    expect(homePathForRole(Role.INSTITUTION_ADMIN)).toBe('/admin/students');
    expect(homePathForRole(Role.STUDENT)).toBe('/student/profile');
  });
});

describe('canRoleSeePath', () => {
  it('deja ver las rutas de la propia sección', () => {
    expect(canRoleSeePath(Role.SUPER_ADMIN, '/superadmin/schools/new')).toBe(true);
    expect(canRoleSeePath(Role.INSTITUTION_ADMIN, '/admin')).toBe(true);
    expect(canRoleSeePath(Role.STUDENT, '/student/profile')).toBe(true);
  });

  it('no deja ver la sección de otro rol', () => {
    expect(canRoleSeePath(Role.STUDENT, '/admin/students')).toBe(false);
    expect(canRoleSeePath(Role.INSTITUTION_ADMIN, '/superadmin/schools')).toBe(false);
    expect(canRoleSeePath(Role.SUPER_ADMIN, '/student/profile')).toBe(false);
  });

  it('no confunde un prefijo parecido con la sección', () => {
    expect(canRoleSeePath(Role.INSTITUTION_ADMIN, '/administracion')).toBe(false);
  });
});
