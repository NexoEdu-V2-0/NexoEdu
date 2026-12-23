import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { processImage } from './process-image';

/** Imagen de 8x8 píxeles con EXIF (descripción y autor) para comprobar que se borra. */
function sample(format: 'jpeg' | 'png' | 'webp' | 'gif', withExif = false): Promise<Buffer> {
  const image = sharp({
    create: { width: 8, height: 8, channels: 3, background: { r: 200, g: 30, b: 30 } },
  });
  const tagged = withExif ? image.withExif({ IFD0: { ImageDescription: 'Foto privada' } }) : image;
  return tagged.toFormat(format).toBuffer();
}

describe('processImage', () => {
  it.each(['jpeg', 'png', 'webp'] as const)('convierte %s a WebP', async (format) => {
    const result = await processImage(await sample(format));
    expect((await sharp(result).metadata()).format).toBe('webp');
  });

  it('borra el EXIF de la imagen', async () => {
    const original = await sample('jpeg', true);
    expect((await sharp(original).metadata()).exif).toBeDefined();
    const result = await processImage(original);
    expect((await sharp(result).metadata()).exif).toBeUndefined();
  });

  it('achica la imagen al lado máximo sin deformarla', async () => {
    const wide = await sharp({
      create: { width: 800, height: 400, channels: 3, background: { r: 0, g: 0, b: 0 } },
    })
      .png()
      .toBuffer();
    const { width, height } = await sharp(await processImage(wide, 512)).metadata();
    expect([width, height]).toEqual([512, 256]);
  });

  it('rechaza un formato de imagen que no está permitido', async () => {
    await expect(processImage(await sample('gif'))).rejects.toMatchObject({
      response: { code: 'FILE_TYPE_NOT_ALLOWED' },
    });
  });

  it('rechaza texto, archivos vacíos y imágenes dañadas', async () => {
    const broken = (await sample('png')).subarray(0, 20);
    for (const data of [Buffer.from('esto no es una imagen'), Buffer.alloc(0), broken]) {
      await expect(processImage(data)).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});
