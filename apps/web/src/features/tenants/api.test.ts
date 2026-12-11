import { describe, expect, it } from 'vitest';
import { createTenant } from './api';

describe('createTenant (simulado hasta T1.8 back)', () => {
  it('devuelve el colegio en PROVISIONING con los datos enviados', async () => {
    const result = await createTenant({
      name: 'Colegio Demo A',
      daneCode: '108001000001',
      neighborhoodId: 12,
      adminEmail: 'admin@colegio-demo.edu.co',
    });

    expect(result).toMatchObject({
      name: 'Colegio Demo A',
      daneCode: '108001000001',
      status: 'PROVISIONING',
    });
    expect(result.id).toMatch(/^[0-9a-f-]{36}$/);
  });
});
