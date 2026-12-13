import { IMPORT_COLUMNS, type CatalogsResponse } from '@nexoedu/shared';
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { TEMPLATE_ROWS, buildCsvTemplate, buildXlsxTemplate } from './template.builder';

const catalogs: CatalogsResponse = {
  documentTypes: [
    { code: 'TI', name: 'Tarjeta de identidad' },
    { code: 'CC', name: 'Cédula de ciudadanía' },
  ],
  genders: [
    { code: 'F', name: 'Femenino' },
    { code: 'M', name: 'Masculino' },
  ],
  grades: [
    { code: '10', name: 'Décimo' },
    { code: '11', name: 'Undécimo' },
  ],
  localities: [{ id: 1, code: 'SO', name: 'Suroccidente' }],
  neighborhoods: [
    { id: 1, localityId: 1, name: 'Alfonso López', code: 'AL' },
    { id: 2, localityId: 1, name: 'Rebolo', code: 'RE' },
  ],
};

async function load(): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load((await buildXlsxTemplate(catalogs)) as unknown as ExcelJS.Buffer);
  return workbook;
}

/** Número de columna (1-based) de un encabezado. */
const columnOf = (header: string) => IMPORT_COLUMNS.findIndex((c) => c.header === header) + 1;

describe('buildXlsxTemplate', () => {
  it('crea las tres hojas y deja oculta "Listas"', async () => {
    const workbook = await load();
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      'Estudiantes',
      'Instrucciones',
      'Listas',
    ]);
    expect(workbook.getWorksheet('Listas')?.state).toBe('veryHidden');
  });

  it('pone solo los encabezados oficiales en negrita y sin filas de datos', async () => {
    const sheet = (await load()).getWorksheet('Estudiantes')!;
    const headers = IMPORT_COLUMNS.map((_, i) => sheet.getCell(1, i + 1).value);
    expect(headers).toEqual(IMPORT_COLUMNS.map((column) => column.header));
    expect(sheet.getCell(1, 1).font?.bold).toBe(true);
    expect(sheet.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
    expect(sheet.getCell(2, 1).value).toBeNull();
  });

  it('agrega validación de lista que apunta a "Listas" en las columnas con catálogo', async () => {
    const sheet = (await load()).getWorksheet('Estudiantes')!;
    const expected: Record<string, string> = {
      tipo_documento: 'Listas!$A$2:$A$3',
      genero: 'Listas!$B$2:$B$3',
      grado: 'Listas!$C$2:$C$3',
      localidad: 'Listas!$D$2:$D$2',
      barrio: 'Listas!$E$2:$E$3',
      por_graduarse: 'Listas!$F$2:$F$3',
    };
    for (const [header, formula] of Object.entries(expected)) {
      const column = columnOf(header);
      for (const row of [2, TEMPLATE_ROWS + 1]) {
        const validation = sheet.getCell(row, column).dataValidation;
        expect(validation.type).toBe('list');
        expect(validation.formulae).toEqual([formula]);
        expect(validation.showErrorMessage).toBe(true);
        expect(validation.error).toContain(header);
      }
      expect(sheet.getCell(TEMPLATE_ROWS + 2, column).dataValidation).toBeUndefined();
    }
    expect(sheet.getCell(2, columnOf('nombres')).dataValidation).toBeUndefined();
  });

  it('guarda los valores de los catálogos en "Listas"', async () => {
    const sheet = (await load()).getWorksheet('Listas')!;
    const column = (n: number) => [2, 3].map((row) => sheet.getCell(row, n).value ?? null);
    expect(column(1)).toEqual(['TI', 'CC']);
    expect(column(2)).toEqual(['F', 'M']);
    expect(column(3)).toEqual(['10', '11']);
    expect(column(4)).toEqual(['Suroccidente', null]);
    expect(column(5)).toEqual(['Alfonso López', 'Rebolo']);
    expect(column(6)).toEqual(['SI', 'NO']);
  });

  it('usa formato de texto en las columnas que Excel suele alterar', async () => {
    const sheet = (await load()).getWorksheet('Estudiantes')!;
    for (const header of ['numero_documento', 'fecha_nacimiento', 'telefono', 'grado', 'grupo']) {
      expect(sheet.getCell(2, columnOf(header)).numFmt).toBe('@');
    }
    expect(sheet.getCell(2, columnOf('nombres')).numFmt).not.toBe('@');
  });

  it('describe cada columna en "Instrucciones"', async () => {
    const sheet = (await load()).getWorksheet('Instrucciones')!;
    const first = sheet.getCell(6, 1).value;
    expect(first).toBe('tipo_documento');
    expect(sheet.getCell(6, 2).value).toBe('Sí');
    expect(sheet.getCell(6, 4).value).toBe('TI');
    expect(sheet.rowCount).toBe(5 + IMPORT_COLUMNS.length);
  });
});

describe('buildCsvTemplate', () => {
  it('empieza con BOM UTF-8 y trae solo la línea de encabezados', () => {
    const buffer = buildCsvTemplate();
    expect([...buffer.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = buffer.toString('utf8').replace('﻿', '');
    expect(text).toBe(`${IMPORT_COLUMNS.map((column) => column.header).join(',')}\r\n`);
    expect(text.split('\r\n').filter(Boolean)).toHaveLength(1);
  });
});
