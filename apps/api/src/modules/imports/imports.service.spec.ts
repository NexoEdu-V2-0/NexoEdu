import { describe, expect, it, vi } from 'vitest';
import type { CatalogService } from '../../core/catalogs/catalog.service';
import { ImportsService } from './imports.service';

function setup() {
  const catalogs = {
    getAll: vi.fn().mockResolvedValue({
      documentTypes: [{ code: 'TI', name: 'Tarjeta de identidad' }],
      genders: [{ code: 'F', name: 'Femenino' }],
      grades: [{ code: '11', name: 'Undécimo' }],
      localities: [{ id: 1, code: 'SO', name: 'Suroccidente' }],
      neighborhoods: [{ id: 1, localityId: 1, name: 'Alfonso López', code: 'AL' }],
    }),
  };
  return { service: new ImportsService(catalogs as unknown as CatalogService), catalogs };
}

describe('ImportsService.getTemplate', () => {
  it('entrega el xlsx con su nombre y tipo de contenido', async () => {
    const { service, catalogs } = setup();
    const file = await service.getTemplate('xlsx');
    expect(file.fileName).toBe('plantilla-estudiantes.xlsx');
    expect(file.contentType).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    // Un .xlsx es un zip: empieza por "PK".
    expect(file.buffer.subarray(0, 2).toString()).toBe('PK');
    expect(catalogs.getAll).toHaveBeenCalledOnce();
  });

  it('entrega el csv sin consultar los catálogos', async () => {
    const { service, catalogs } = setup();
    const file = await service.getTemplate('csv');
    expect(file.fileName).toBe('plantilla-estudiantes.csv');
    expect(file.contentType).toBe('text/csv; charset=utf-8');
    expect(file.buffer.toString('utf8')).toContain('tipo_documento,numero_documento');
    expect(catalogs.getAll).not.toHaveBeenCalled();
  });
});
