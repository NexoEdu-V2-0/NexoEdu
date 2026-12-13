import { describe, expect, it } from 'vitest';
import { IMPORT_COLUMNS, IMPORT_TEMPLATE_FORMATS } from './imports';

describe('IMPORT_COLUMNS', () => {
  it('no repite encabezados ni claves', () => {
    const headers = IMPORT_COLUMNS.map((column) => column.header);
    const keys = IMPORT_COLUMNS.map((column) => column.key);
    expect(new Set(headers).size).toBe(headers.length);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('respeta el orden del contrato', () => {
    expect(IMPORT_COLUMNS.map((column) => column.header)).toEqual([
      'tipo_documento',
      'numero_documento',
      'nombres',
      'apellidos',
      'fecha_nacimiento',
      'genero',
      'correo',
      'telefono',
      'direccion',
      'localidad',
      'barrio',
      'grado',
      'grupo',
      'por_graduarse',
    ]);
  });

  it('deja opcionales solo teléfono, dirección, grupo y por_graduarse', () => {
    const optional = IMPORT_COLUMNS.filter((column) => !column.required).map((c) => c.header);
    expect(optional).toEqual(['telefono', 'direccion', 'grupo', 'por_graduarse']);
  });
});

describe('IMPORT_TEMPLATE_FORMATS', () => {
  it('ofrece xlsx y csv', () => {
    expect([...IMPORT_TEMPLATE_FORMATS]).toEqual(['xlsx', 'csv']);
  });
});
