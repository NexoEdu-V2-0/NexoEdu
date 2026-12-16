import { describe, expect, it } from 'vitest';
import { forecastInvitations, IMPORT_SORT_VALUES, parseImportSort } from './imports-list.rules';

describe('parseImportSort', () => {
  it('sin sort usa la carga más reciente primero', () => {
    expect(parseImportSort(undefined)).toEqual({ field: 'createdAt', direction: 'desc' });
  });

  it('un campo sin guion es ascendente y con guion es descendente', () => {
    expect(parseImportSort('fileName')).toEqual({ field: 'fileName', direction: 'asc' });
    expect(parseImportSort('-errorCount')).toEqual({ field: 'errorCount', direction: 'desc' });
  });

  it('acepta cada campo en las dos direcciones', () => {
    expect(IMPORT_SORT_VALUES).toEqual([
      'fileName',
      '-fileName',
      'createdAt',
      '-createdAt',
      'totalRows',
      '-totalRows',
      'errorCount',
      '-errorCount',
    ]);
  });
});

describe('forecastInvitations', () => {
  it('sin tope (sin Redis) todas salen hoy', () => {
    expect(forecastInvitations(80, null)).toEqual({ today: 80, later: 0 });
  });

  it('con cupo suficiente todas salen hoy', () => {
    expect(forecastInvitations(80, 300)).toEqual({ today: 80, later: 0 });
  });

  it('lo que pasa del cupo queda para otro día', () => {
    expect(forecastInvitations(500, 120)).toEqual({ today: 120, later: 380 });
  });

  it('sin cupo hoy, todas quedan para después', () => {
    expect(forecastInvitations(10, 0)).toEqual({ today: 0, later: 10 });
  });

  it('un lote sin estudiantes nuevos no manda invitaciones', () => {
    expect(forecastInvitations(0, 50)).toEqual({ today: 0, later: 0 });
  });
});
