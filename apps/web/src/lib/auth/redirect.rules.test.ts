import { Role } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import { pathAfterLogin } from './redirect.rules';

describe('pathAfterLogin', () => {
  it('sin redirectTo lleva al inicio del rol', () => {
    expect(pathAfterLogin(null, Role.SUPER_ADMIN)).toBe('/superadmin/schools');
    expect(pathAfterLogin('', Role.STUDENT)).toBe('/student/profile');
  });

  it('respeta una ruta interna', () => {
    expect(pathAfterLogin('/superadmin/schools/new?x=1', Role.SUPER_ADMIN)).toBe(
      '/superadmin/schools/new?x=1',
    );
  });

  it.each(['https://sitio-falso.test', '//sitio-falso.test', '/\\sitio-falso.test', 'admin'])(
    'ignora "%s" porque no es una ruta interna',
    (redirectTo) => {
      expect(pathAfterLogin(redirectTo, Role.INSTITUTION_ADMIN)).toBe('/admin/students');
    },
  );

  it('no vuelve al login', () => {
    expect(pathAfterLogin('/login?redirectTo=/x', Role.SUPER_ADMIN)).toBe('/superadmin/schools');
  });
});
