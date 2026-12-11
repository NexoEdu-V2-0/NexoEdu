import { describe, expect, it } from 'vitest';
import { Role } from '@nexoedu/shared';

// Prueba de humo de T0.7: confirma que Vite resuelve @nexoedu/shared en dev,
// build y test (no solo TypeScript al compilar).
describe('@nexoedu/shared en la web', () => {
  it('expone los roles del alcance de NexoEdu v2', () => {
    expect(Role.SUPER_ADMIN).toBe('SUPER_ADMIN');
    expect(Role.INSTITUTION_ADMIN).toBe('INSTITUTION_ADMIN');
    expect(Role.STUDENT).toBe('STUDENT');
  });
});
