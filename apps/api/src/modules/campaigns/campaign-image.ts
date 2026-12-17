import { BadRequestException } from '@nestjs/common';
import { ErrorCode } from '@nexoedu/shared';
import sharp from 'sharp';

const ALLOWED_FORMATS = ['jpeg', 'png', 'webp'];

function notAllowed(): never {
  throw new BadRequestException({
    code: ErrorCode.FILE_TYPE_NOT_ALLOWED,
    message: 'La imagen debe ser JPG, PNG o WebP.',
  });
}

/**
 * Valida la imagen de una campaña y la deja lista para guardar.
 *
 * El tipo se detecta por el contenido, no por la extensión ni por el `Content-Type`
 * que manda el navegador (ambos se falsifican). Después se vuelve a codificar a WebP:
 * sharp no copia los metadatos si no se le pide, así que se pierde el EXIF (por
 * ejemplo el GPS de una foto). `rotate()` aplica antes la orientación del EXIF para
 * que la imagen no quede girada.
 *
 * @param data bytes del archivo subido.
 * @returns la imagen en WebP, sin metadatos.
 * @throws BadRequestException `FILE_TYPE_NOT_ALLOWED` si no es JPG, PNG o WebP o está dañada.
 */
export async function processCampaignImage(data: Buffer): Promise<Buffer> {
  try {
    // El límite de píxeles evita que una imagen diminuta en bytes pero enorme al
    // descomprimirse nos agote la memoria.
    const image = sharp(data, { limitInputPixels: 40_000_000 });
    const { format } = await image.metadata();
    if (!format || !ALLOWED_FORMATS.includes(format)) notAllowed();
    return await image.rotate().webp({ quality: 80 }).toBuffer();
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    // Un archivo dañado o que no es imagen: mismo error, sin detalles internos de sharp.
    return notAllowed();
  }
}
