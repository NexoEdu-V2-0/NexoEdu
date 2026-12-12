import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { runWithRequestContext } from '../common/context/request-context';
import { TenantPrismaFactory } from './tenant-prisma.factory';

const SCHEMA_A = 'tenant_aaaaaaaaaaaa';
const SCHEMA_B = 'tenant_bbbbbbbbbbbb';
const SCHEMA_C = 'tenant_cccccccccccc';

// Crear un PrismaClient no abre conexiones (solo al primer query), así que
// estas pruebas no necesitan base de datos.
function createFactory(clientCacheSize = 20) {
  return new TenantPrismaFactory({
    databaseUrl: 'postgresql://user:pass@localhost:5432/db',
    poolMax: 2,
    clientCacheSize,
  });
}

describe('TenantPrismaFactory.forSchema', () => {
  it('devuelve la misma instancia para el mismo schema', () => {
    const factory = createFactory();
    expect(factory.forSchema(SCHEMA_A)).toBe(factory.forSchema(SCHEMA_A));
  });

  it('devuelve clientes distintos para colegios distintos', () => {
    const factory = createFactory();
    expect(factory.forSchema(SCHEMA_A)).not.toBe(factory.forSchema(SCHEMA_B));
  });

  it.each(['public', 'tenant_ABCDEF012345', 'tenant_123', 'tenant_aaaaaaaaaaaa"; DROP'])(
    'rechaza el nombre inválido "%s"',
    (name) => {
      expect(() => createFactory().forSchema(name)).toThrow(/inválido/);
    },
  );

  it('con caché de 2 y 3 colegios expulsa el más viejo y lo desconecta', () => {
    const factory = createFactory(2);
    const clientA = factory.forSchema(SCHEMA_A);
    const disconnectA = vi.spyOn(clientA, '$disconnect').mockResolvedValue();
    factory.forSchema(SCHEMA_B);
    factory.forSchema(SCHEMA_C);

    expect(disconnectA).toHaveBeenCalledOnce();
    // Como A salió de la caché, pedirlo otra vez crea un cliente nuevo.
    expect(factory.forSchema(SCHEMA_A)).not.toBe(clientA);
  });

  it('usar un cliente lo salva de la expulsión (se expulsa el menos usado)', () => {
    const factory = createFactory(2);
    const clientA = factory.forSchema(SCHEMA_A);
    const clientB = factory.forSchema(SCHEMA_B);
    const disconnectB = vi.spyOn(clientB, '$disconnect').mockResolvedValue();
    factory.forSchema(SCHEMA_A); // A pasa a ser el más reciente
    factory.forSchema(SCHEMA_C); // sale B

    expect(disconnectB).toHaveBeenCalledOnce();
    expect(factory.forSchema(SCHEMA_A)).toBe(clientA);
  });

  it('al apagar la API desconecta todos los clientes', async () => {
    const factory = createFactory();
    const spies = [SCHEMA_A, SCHEMA_B].map((schema) =>
      vi.spyOn(factory.forSchema(schema), '$disconnect').mockResolvedValue(),
    );
    await factory.onModuleDestroy();
    spies.forEach((spy) => expect(spy).toHaveBeenCalledOnce());
  });
});

describe('TenantPrismaFactory.forCurrentTenant', () => {
  const context = { correlationId: 'test', ip: '127.0.0.1' };

  it('usa el schema del colegio de la petición', () => {
    const factory = createFactory();
    const tenant = { id: 'id-a', schemaName: SCHEMA_A, accessMode: 'NORMAL' as const };
    const client = runWithRequestContext({ ...context, tenant }, () => factory.forCurrentTenant());
    expect(client).toBe(factory.forSchema(SCHEMA_A));
  });

  it('sin colegio en la petición falla cerrado con 403', () => {
    const factory = createFactory();
    expect(() => runWithRequestContext(context, () => factory.forCurrentTenant())).toThrow(
      ForbiddenException,
    );
  });

  it('fuera de una petición también responde 403', () => {
    expect(() => createFactory().forCurrentTenant()).toThrow(ForbiddenException);
  });
});
