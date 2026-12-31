import { describe, expect, it } from 'vitest';
import { createTenantAdminSchema, createTenantSchema } from './schema';

const valid = {
  name: 'Colegio Demo A',
  daneCode: '108001000001',
  neighborhoodId: 12,
  adminEmail: 'admin@colegio-demo.edu.co',
};

// Devuelve el primer mensaje de error del campo, o undefined si pasó.
function errorFor(input: unknown, field: string): string | undefined {
  const result = createTenantSchema.safeParse(input);
  if (result.success) return undefined;
  return result.error.issues.find((issue) => issue.path[0] === field)?.message;
}

describe('createTenantSchema', () => {
  it('acepta una institución válido', () => {
    expect(createTenantSchema.safeParse(valid).success).toBe(true);
  });

  it('deja el correo en minúsculas y sin espacios', () => {
    const result = createTenantSchema.parse({ ...valid, adminEmail: '  Admin@Colegio.EDU.co ' });
    expect(result.adminEmail).toBe('admin@colegio.edu.co');
  });

  it('pide el nombre', () => {
    expect(errorFor({ ...valid, name: '   ' }, 'name')).toBe(
      'Escribe el nombre de la institución.',
    );
  });

  it.each(['10800100000', '1080010000012', '10800100000A'])(
    'rechaza el DANE "%s" (no son 12 dígitos)',
    (daneCode) => {
      expect(errorFor({ ...valid, daneCode }, 'daneCode')).toBe(
        'El código DANE debe tener exactamente 12 dígitos.',
      );
    },
  );

  it('rechaza un correo inválido', () => {
    expect(errorFor({ ...valid, adminEmail: 'admin@' }, 'adminEmail')).toBe(
      'Escribe un correo válido para el administrador.',
    );
  });

  it('pide el barrio', () => {
    const withoutNeighborhood: Partial<typeof valid> = { ...valid };
    delete withoutNeighborhood.neighborhoodId;
    expect(errorFor(withoutNeighborhood, 'neighborhoodId')).toBe(
      'Elige el barrio de la institución.',
    );
  });
});

describe('createTenantAdminSchema', () => {
  it('normaliza el correo a minúsculas y sin espacios', () => {
    expect(createTenantAdminSchema.parse({ email: '  Orientacion@Ejemplo.edu.co ' })).toEqual({
      email: 'orientacion@ejemplo.edu.co',
    });
  });

  it('rechaza un correo mal escrito', () => {
    const result = createTenantAdminSchema.safeParse({ email: 'orientacion@' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Escribe un correo válido.');
  });
});
