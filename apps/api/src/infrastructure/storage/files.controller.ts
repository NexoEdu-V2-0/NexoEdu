import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { loadStorageConfig } from '../../config/env';
import { verifyStorageSignature } from './storage.rules';
import { StorageService } from './storage.service';

/**
 * Sirve las imágenes del adaptador `local` con enlaces firmados. No usa sesión: la
 * firma es la autorización, igual que una URL firmada de Azure.
 */
@ApiExcludeController()
@Public()
@Controller('files')
export class FilesController {
  constructor(private readonly storage: StorageService) {}

  /** Entrega la imagen si la firma es válida y no ha vencido; si no, 404. */
  @Get('*key')
  async download(
    // Express 5 entrega el comodín como arreglo de tramos de la ruta.
    @Param('key') segments: string | string[],
    @Query('exp') exp: string | undefined,
    @Query('sig') sig: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const key = Array.isArray(segments) ? segments.join('/') : segments;
    const config = loadStorageConfig();
    // Con Azure las imágenes no pasan por aquí: ni siquiera revisamos la firma.
    if (config.provider !== 'local') throw new NotFoundException('No encontramos ese archivo.');
    const expiresAt = Number(exp);
    const now = Date.now();
    // Mismo 404 para firma mala, enlace vencido y archivo inexistente: no damos pistas.
    if (
      typeof sig !== 'string' ||
      !verifyStorageSignature(key, expiresAt, sig, config.signingSecret, now)
    ) {
      throw new NotFoundException('No encontramos ese archivo.');
    }
    const data = await this.storage.readLocal(key);
    const remaining = Math.max(0, expiresAt - Math.floor(now / 1000));
    res.setHeader('Cache-Control', `private, max-age=${remaining}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(data, { type: 'image/webp' });
  }
}
