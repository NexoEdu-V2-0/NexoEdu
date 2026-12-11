import type { Neighborhood } from '@nexoedu/shared';
import { describe, expect, it } from 'vitest';
import { neighborhoodsByLocality } from './catalogs.rules';

// Barrios ficticios de dos localidades, desordenados a propósito.
const neighborhoods: Neighborhood[] = [
  { id: 3, localityId: 1, name: 'Villa Norte', code: 'VN' },
  { id: 1, localityId: 1, name: 'Ángeles', code: 'AN' },
  { id: 2, localityId: 2, name: 'Centro Demo', code: 'CD' },
  { id: 4, localityId: 1, name: 'Bosque', code: 'BO' },
];

describe('neighborhoodsByLocality', () => {
  it('devuelve solo los barrios de la localidad, ordenados por nombre', () => {
    const result = neighborhoodsByLocality(neighborhoods, 1);
    expect(result.map((n) => n.name)).toEqual(['Ángeles', 'Bosque', 'Villa Norte']);
  });

  it('devuelve una lista vacía si no hay localidad elegida', () => {
    expect(neighborhoodsByLocality(neighborhoods, null)).toEqual([]);
    expect(neighborhoodsByLocality(neighborhoods, undefined)).toEqual([]);
  });

  it('devuelve una lista vacía si la localidad no tiene barrios', () => {
    expect(neighborhoodsByLocality(neighborhoods, 99)).toEqual([]);
  });

  it('no cambia la lista original', () => {
    const copy = [...neighborhoods];
    neighborhoodsByLocality(neighborhoods, 1);
    expect(neighborhoods).toEqual(copy);
  });
});
