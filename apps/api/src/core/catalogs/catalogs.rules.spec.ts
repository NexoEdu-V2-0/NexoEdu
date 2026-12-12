import { describe, expect, it } from 'vitest';
import type { CatalogsResponse } from '@nexoedu/shared';
import { findCatalogErrors } from './catalogs.rules';

// Catálogos de juguete: dos localidades y un barrio en cada una.
const catalogs: CatalogsResponse = {
  documentTypes: [{ code: 'TI', name: 'Tarjeta de identidad' }],
  genders: [{ code: 'F', name: 'Femenino' }],
  grades: [{ code: '11', name: 'Undécimo' }],
  localities: [
    { id: 1, code: 'norte-centro-historico', name: 'Norte-Centro Histórico' },
    { id: 5, code: 'riomar', name: 'Riomar' },
  ],
  neighborhoods: [
    { id: 10, localityId: 1, code: 'el-prado', name: 'El Prado' },
    { id: 20, localityId: 5, code: 'villa-country', name: 'Villa Country' },
  ],
};

describe('findCatalogErrors', () => {
  it('no devuelve errores si todos los códigos existen y el barrio es de la localidad', () => {
    const errors = findCatalogErrors(catalogs, {
      documentTypeCode: 'TI',
      genderCode: 'F',
      gradeCode: '11',
      localityId: 1,
      neighborhoodId: 10,
    });
    expect(errors).toEqual([]);
  });

  it('no revisa nada si no llega ningún código', () => {
    expect(findCatalogErrors(catalogs, {})).toEqual([]);
  });

  it('marca el barrio cuando pertenece a otra localidad', () => {
    const errors = findCatalogErrors(catalogs, { localityId: 1, neighborhoodId: 20 });
    expect(errors).toEqual([
      { field: 'neighborhoodId', message: 'El barrio no pertenece a la localidad seleccionada.' },
    ]);
  });

  it('acepta un barrio que existe aunque no llegue la localidad', () => {
    expect(findCatalogErrors(catalogs, { neighborhoodId: 20 })).toEqual([]);
  });

  it('marca cada código que no existe, campo por campo', () => {
    const errors = findCatalogErrors(catalogs, {
      documentTypeCode: 'XX',
      genderCode: 'Z',
      gradeCode: '0',
      localityId: 99,
      neighborhoodId: 999,
    });
    expect(errors.map((error) => error.field)).toEqual([
      'documentTypeCode',
      'genderCode',
      'gradeCode',
      'localityId',
      'neighborhoodId',
    ]);
  });

  it('distingue mayúsculas: "ti" no es el código "TI"', () => {
    expect(findCatalogErrors(catalogs, { documentTypeCode: 'ti' })).toHaveLength(1);
  });
});
