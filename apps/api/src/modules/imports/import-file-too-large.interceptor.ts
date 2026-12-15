import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  PayloadTooLargeException,
} from '@nestjs/common';
import { ErrorCode } from '@nexoedu/shared';
import { catchError, type Observable } from 'rxjs';
import { loadImportsConfig } from '../../config/env';

/**
 * Convierte el 413 que lanza multer cuando el archivo pasa el límite en el
 * error del contrato (`IMPORT_FILE_TOO_LARGE`, con mensaje en español).
 * Va antes de `FileInterceptor` en `@UseInterceptors`, porque el error nace ahí.
 * Solo toca ese 413; cualquier otro error pasa tal cual.
 */
@Injectable()
export class ImportFileTooLargeInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((error: unknown) => {
        if (!(error instanceof PayloadTooLargeException)) throw error;
        throw new PayloadTooLargeException({
          code: ErrorCode.IMPORT_FILE_TOO_LARGE,
          message: `El archivo supera el máximo de ${loadImportsConfig().maxFileMb} MB.`,
        });
      }),
    );
  }
}
