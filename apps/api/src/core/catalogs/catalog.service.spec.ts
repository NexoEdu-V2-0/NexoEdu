import { describe, expect, it, vi, type Mock } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import type { CatalogsResponse } from '@nexoedu/shared';
import { CatalogService } from './catalog.service';
import type { CatalogsRepository } from './catalogs.repository';

const catalogs: CatalogsResponse = {
  documentTypes: [],
  genders: [],
  grades: [],
  localities: [{ id: 1, code: 'norte-centro-historico', name: 'Norte-Centro Histórico' }],
  neighborhoods: [{ id: 10, localityId: 1, code: 'el-prado', name: 'El Prado' }],
};

/** Crea el servicio con un repositorio falso (sin base de datos). */
function createService(findAllActive: Mock) {
  const repository = { findAllActive } as unknown as CatalogsRepository;
  return new CatalogService(repository);
}

describe('CatalogService', () => {
  it('consulta la base una sola vez y luego responde desde memoria', async () => {
    const findAllActive = vi.fn().mockResolvedValue(catalogs);
    const service = createService(findAllActive);

    await service.getAll();
    await service.getAll();

    expect(findAllActive).toHaveBeenCalledTimes(1);
  });

  it('si la base falla, no guarda el error y vuelve a intentar', async () => {
    const findAllActive = vi
      .fn()
      .mockRejectedValueOnce(new Error('sin conexión'))
      .mockResolvedValue(catalogs);
    const service = createService(findAllActive);

    await expect(service.getAll()).rejects.toThrow('sin conexión');
    await expect(service.getAll()).resolves.toEqual(catalogs);
  });

  it('assertValid lanza 400 con el detalle si el barrio no es de la localidad', async () => {
    const service = createService(vi.fn().mockResolvedValue(catalogs));

    const promise = service.assertValid({ localityId: 1, neighborhoodId: 99 });

    await expect(promise).rejects.toBeInstanceOf(BadRequestException);
    await expect(promise).rejects.toMatchObject({
      response: { code: 'VALIDATION_FAILED', details: [{ field: 'neighborhoodId' }] },
    });
  });

  it('assertValid no lanza nada si los códigos son válidos', async () => {
    const service = createService(vi.fn().mockResolvedValue(catalogs));
    await expect(
      service.assertValid({ localityId: 1, neighborhoodId: 10 }),
    ).resolves.toBeUndefined();
  });
});
