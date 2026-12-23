import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  PayloadTooLargeException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ErrorCode } from '@nexoedu/shared';
import { catchError, type Observable } from 'rxjs';
import { loadCampaignImageMaxMb } from '../../config/env';

/**
 * Convierte el 413 que lanza multer cuando la imagen pasa el límite en el error del
 * contrato (`FILE_TOO_LARGE`, con mensaje en español). Va antes de `FileInterceptor`
 * en `@UseInterceptors`, porque el error nace ahí. Cualquier otro error pasa tal cual.
 */
@Injectable()
export class ImageTooLargeInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((error: unknown) => {
        if (!(error instanceof PayloadTooLargeException)) throw error;
        throw new PayloadTooLargeException({
          code: ErrorCode.FILE_TOO_LARGE,
          message: `La imagen supera el máximo de ${loadCampaignImageMaxMb()} MB.`,
        });
      }),
    );
  }
}

/**
 * Interceptores para recibir una imagen en el campo `image`. El límite es
 * `CAMPAIGN_IMAGE_MAX_MB` y sirve para portadas y logos.
 * multer la deja en memoria (sin `storage`): nunca se escribe en disco sin validar.
 */
export const imageUpload = () => [
  ImageTooLargeInterceptor,
  FileInterceptor('image', {
    limits: { fileSize: loadCampaignImageMaxMb() * 1024 * 1024, files: 1 },
  }),
];

/** Cuerpo multipart de esas rutas, para Swagger. */
export const imageBody = {
  schema: {
    type: 'object',
    required: ['image'],
    properties: { image: { type: 'string', format: 'binary' } },
  },
};
