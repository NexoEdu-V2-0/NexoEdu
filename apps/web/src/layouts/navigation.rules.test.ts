import { Role } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import { homePathForRole } from './navigation.rules';

describe('homePathForRole', () => {
  it('lleva a cada rol a su inicio (contratos §5)', () => {
    expect(homePathForRole(Role.SUPER_ADMIN)).toBe('/superadmin/dashboard');
    expect(homePathForRole(Role.INSTITUTION_ADMIN)).toBe('/admin/dashboard');
    expect(homePathForRole(Role.STUDENT)).toBe('/student/profile');
  });
});
