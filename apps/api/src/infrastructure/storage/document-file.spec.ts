import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { processDocument, toDownload } from './document-file';
import { buildDocumentKey, isDocumentKey, isValidStorageKey } from './storage.rules';

const photo = () =>
  sharp({ create: { width: 20, height: 20, channels: 3, background: 'white' } })
    .withExif({ IFD0: { Artist: 'Prueba' } })
    .jpeg()
    .toBuffer();

describe('processDocument', () => {
  it('deja el PDF igual y limpia los metadatos de la foto', async () => {
    const pdf = Buffer.from('%PDF-1.4 prueba');
    expect(await processDocument(pdf, false)).toEqual({ data: pdf, extension: 'pdf' });

    const result = await processDocument(await photo(), true);
    expect(result.extension).toBe('webp');
    expect((await sharp(result.data).metadata()).exif).toBeUndefined();
  });

  it('rechaza lo que no es PDF ni foto, y una foto donde va el PDF', async () => {
    const rejected = { response: { code: 'FILE_TYPE_NOT_ALLOWED' } };
    await expect(processDocument(Buffer.from('<html>'), true)).rejects.toMatchObject(rejected);
    await expect(processDocument(await photo(), false)).rejects.toMatchObject(rejected);
  });
});

describe('toDownload', () => {
  it('siempre es descarga y el nombre no puede romper la cabecera', () => {
    const { disposition } = toDownload({
      data: Buffer.from('x'),
      name: 'Salida "9°"\r\nX: 1',
      extension: 'pdf',
    }).getHeaders();
    expect(disposition).toMatch(/^attachment; filename="documento\.pdf"; filename\*=UTF-8''/);
    expect(disposition).not.toMatch(/[\r\n]/);
  });
});

it('la clave de un documento es válida y se distingue de las imágenes', () => {
  const key = buildDocumentKey('0b0e7c9a-3f5d-4a1e-9c2b-5d6f7a8b9c0d', 'pdf');
  expect(isValidStorageKey(key)).toBe(true);
  expect(isDocumentKey(key)).toBe(true);
  expect(isValidStorageKey('documents/../secreto.pdf')).toBe(false);
});
