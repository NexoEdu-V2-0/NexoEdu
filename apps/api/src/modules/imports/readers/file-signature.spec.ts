import { describe, expect, it } from 'vitest';
import { detectImportFileType } from './file-signature';

const zip = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x01]);
const text = Buffer.from('tipo_documento,numero_documento\n', 'utf8');

describe('detectImportFileType', () => {
  it('reconoce un .xlsx con firma de zip', () => {
    expect(detectImportFileType('estudiantes.xlsx', zip)).toBe('xlsx');
  });

  it('ignora mayúsculas en la extensión', () => {
    expect(detectImportFileType('ESTUDIANTES.XLSX', zip)).toBe('xlsx');
    expect(detectImportFileType('datos.CSV', text)).toBe('csv');
  });

  it('rechaza un falso .xlsx que en realidad es texto', () => {
    expect(detectImportFileType('falso.xlsx', text)).toBeNull();
  });

  it('rechaza un .csv que en realidad es un zip', () => {
    expect(detectImportFileType('falso.csv', zip)).toBeNull();
  });

  it('rechaza un .csv binario con bytes nulos', () => {
    expect(detectImportFileType('raro.csv', Buffer.from([0x61, 0x00, 0x62]))).toBeNull();
  });

  it('acepta un .csv con BOM', () => {
    const withBom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), text]);
    expect(detectImportFileType('datos.csv', withBom)).toBe('csv');
  });

  it('rechaza otras extensiones', () => {
    expect(detectImportFileType('datos.xls', zip)).toBeNull();
    expect(detectImportFileType('datos.txt', text)).toBeNull();
    expect(detectImportFileType('datos', text)).toBeNull();
  });

  it('rechaza un archivo vacío', () => {
    expect(detectImportFileType('datos.xlsx', Buffer.alloc(0))).toBeNull();
  });
});
