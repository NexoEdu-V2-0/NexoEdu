import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  PayloadTooLargeException,
  StreamableFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CAMPAIGN_DOCUMENT_MAX_MB, ErrorCode } from '@nexoedu/shared';
import { catchError, type Observable } from 'rxjs';
import { processImage } from './process-image';

/** Lado máximo de la foto de un documento: se lee bien y pesa poco. */
const PHOTO_MAX_SIDE = 2000;

/** Convierte el 413 de multer en el error del contrato, con mensaje en español. */
@Injectable()
export class DocumentTooLargeInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((error: unknown) => {
        if (!(error instanceof PayloadTooLargeException)) throw error;
        throw new PayloadTooLargeException({
          code: ErrorCode.FILE_TOO_LARGE,
          message: `El archivo supera el máximo de ${CAMPAIGN_DOCUMENT_MAX_MB} MB.`,
        });
      }),
    );
  }
}

/** Interceptores para recibir un documento en el campo `file`. Queda en memoria, no en disco. */
export const documentUpload = () => [
  DocumentTooLargeInterceptor,
  FileInterceptor('file', {
    limits: { fileSize: CAMPAIGN_DOCUMENT_MAX_MB * 1024 * 1024, files: 1 },
  }),
];

/** Archivo revisado y listo para guardar. */
export interface ProcessedDocument {
  data: Buffer;
  extension: 'pdf' | 'webp';
}

/**
 * Revisa un documento por su contenido, no por su nombre. Un PDF queda igual; una
 * foto se vuelve a codificar, así pierde los metadatos (por ejemplo el GPS).
 * @param allowPhoto `false` para el documento de la institución, que siempre es PDF.
 * @throws BadRequestException `FILE_TYPE_NOT_ALLOWED` si no es uno de los permitidos.
 */
export async function processDocument(
  data: Buffer,
  allowPhoto: boolean,
): Promise<ProcessedDocument> {
  if (data.subarray(0, 5).toString('latin1') === '%PDF-') return { data, extension: 'pdf' };
  const notAllowed = new BadRequestException({
    code: ErrorCode.FILE_TYPE_NOT_ALLOWED,
    message: allowPhoto
      ? 'Sube un PDF o una foto en JPG, PNG o WebP.'
      : 'El documento debe ser un PDF.',
  });
  if (!allowPhoto) throw notAllowed;
  try {
    return { data: await processImage(data, PHOTO_MAX_SIDE), extension: 'webp' };
  } catch {
    throw notAllowed;
  }
}

/** Archivo que la API entrega ella misma. */
export interface DocumentDownload {
  data: Buffer;
  /** Nombre para mostrar, sin extensión. */
  name: string;
  extension: 'pdf' | 'webp';
}

/**
 * Respuesta con el archivo. Siempre como descarga: un PDF que subió otra persona
 * no se abre dentro de nuestro dominio.
 */
export function toDownload({ data, name, extension }: DocumentDownload): StreamableFile {
  const fileName = encodeURIComponent(`${name}.${extension}`).replace(/['()*]/g, '');
  return new StreamableFile(data, {
    type: extension === 'pdf' ? 'application/pdf' : 'image/webp',
    disposition: `attachment; filename="documento.${extension}"; filename*=UTF-8''${fileName}`,
  });
}
