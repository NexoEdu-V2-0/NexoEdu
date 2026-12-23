import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { AuditAction, ErrorCode, type SchoolLogo } from '@nexoedu/shared';
import { RequestContext } from '../../common/context/request-context';
import { processImage } from '../../infrastructure/storage/process-image';
import { buildLogoKey } from '../../infrastructure/storage/storage.rules';
import { StorageService } from '../../infrastructure/storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { TenantsRepository } from './tenants.repository';

// El logo se ve pequeño (menú lateral); con esto sobra incluso en pantallas densas.
const LOGO_MAX_SIDE = 512;

/**
 * Logo del colegio de la sesión (HU-26). El colegio siempre sale de la membresía
 * del usuario, así que nadie puede ver ni cambiar el logo de otro.
 */
@Injectable()
export class SchoolLogoService {
  private readonly logger = new Logger(SchoolLogoService.name);

  constructor(
    private readonly repository: TenantsRepository,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  /** @returns la URL firmada del logo, o `null` si el colegio no tiene. */
  async get(): Promise<SchoolLogo> {
    const { id } = RequestContext.getTenantOrThrow();
    const key = await this.repository.findLogoKey(id);
    return { logoUrl: key ? await this.storage.getSignedUrl(key) : null };
  }

  /**
   * Cambia el logo y borra el anterior.
   * @param file archivo en memoria que dejó multer; `undefined` si no mandaron `image`.
   * @throws BadRequestException (400) `VALIDATION_FAILED` si falta el archivo y
   *   `FILE_TYPE_NOT_ALLOWED` si no es una imagen válida.
   */
  async update(file: { buffer: Buffer } | undefined): Promise<SchoolLogo> {
    if (!file) {
      const message = 'Envía la imagen en el campo "image".';
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_FAILED,
        message,
        details: [{ field: 'image', message }],
      });
    }
    const { id } = RequestContext.getTenantOrThrow();
    const data = await processImage(file.buffer, LOGO_MAX_SIDE);
    const previous = await this.repository.findLogoKey(id);
    const key = buildLogoKey(id);
    await this.storage.put(key, data, 'image/webp');
    try {
      await this.repository.updateLogoKey(id, key);
    } catch (error) {
      // Si la base falla, no dejamos un archivo huérfano.
      await this.deleteQuietly(key);
      throw error;
    }
    // El anterior se borra al final: si algo falla antes, el colegio no se queda sin logo.
    if (previous) await this.deleteQuietly(previous);
    await this.audit.log({
      action: AuditAction.TENANT_LOGO_UPDATED,
      entityType: 'tenant',
      entityId: id,
      tenantId: id,
    });
    return { logoUrl: await this.storage.getSignedUrl(key) };
  }

  // Borrar un archivo viejo es limpieza: si falla, lo anotamos y seguimos.
  private async deleteQuietly(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch {
      this.logger.warn(`No se pudo borrar un archivo de almacenamiento: ${key}`);
    }
  }
}
