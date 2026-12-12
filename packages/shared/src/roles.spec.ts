import { describe, expect, it } from 'vitest';
import { Role } from './roles';

describe('Role', () => {
  it('incluye exactamente los tres roles del alcance de NexoEdu v2 (ADR 0004)', () => {
    expect(Object.values(Role)).toEqual(['SUPER_ADMIN', 'INSTITUTION_ADMIN', 'STUDENT']);
  });
});
