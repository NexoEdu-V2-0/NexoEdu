import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

describe('barranquilla-barrios.geojson', () => {
  it('cada código existe en el catálogo y sale una sola vez', () => {
    const { features } = readJson<{ features: { properties: { code: string | null } }[] }>(
      'public/geo/barranquilla-barrios.geojson',
    );
    const catalog = readJson<{ code: string }[]>('../api/prisma/seed/data/neighborhoods.json');
    const known = new Set(catalog.map(({ code }) => code));
    const codes = features.flatMap(({ properties }) => properties.code ?? []);
    expect(codes.filter((code) => !known.has(code))).toEqual([]);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toHaveLength(167);
  });
});
