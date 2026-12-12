import { describe, expect, it } from 'vitest';
import { Role } from '@nexoedu/shared';

// Prueba de humo de T0.7: confirma que la API resuelve @nexoedu/shared como
// dependencia real (workspace:*) y no solo como tipo de compilación.
describe('@nexoedu/shared en la API', () => {
  it('expone los roles del alcance de NexoEdu v2', () => {
    expect(Role.SUPER_ADMIN).toBe('SUPER_ADMIN');
    expect(Role.INSTITUTION_ADMIN).toBe('INSTITUTION_ADMIN');
    expect(Role.STUDENT).toBe('STUDENT');
  });
});
