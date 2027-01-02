import { NotFoundException } from '@nestjs/common';
import { LocalStorageAdapter } from './adapters/local-storage.adapter';
import { isDocumentKey, isValidStorageKey } from './storage.rules';
import type { StorageAdapter } from './storage.types';

/**
 * Guarda y entrega archivos sin que el resto de la API sepa dónde viven (S3 o disco).
 * Los módulos solo guardan la clave; la URL firmada se pide al responder.
 */
export class StorageService {
  constructor(private readonly adapter: StorageAdapter) {}

  /**
   * Guarda el archivo bajo la clave.
   * @throws Error si la clave no tiene la forma permitida.
   */
  put(key: string, data: Buffer, contentType: string): Promise<void> {
    this.assertKey(key);
    return this.adapter.put(key, data, contentType);
  }

  /** URL de solo lectura que vence a los `STORAGE_SIGNED_URL_TTL_MINUTES`. */
  getSignedUrl(key: string): Promise<string> {
    this.assertKey(key);
    if (isDocumentKey(key)) throw new Error('Un documento no se entrega con un enlace firmado');
    return this.adapter.getSignedUrl(key);
  }

  /**
   * Trae el archivo para que la API lo entregue ella misma (documentos de campaña).
   * @returns los bytes, o `null` si no existe.
   */
  read(key: string): Promise<Buffer | null> {
    this.assertKey(key);
    return this.adapter.read(key);
  }

  /** Borra el archivo; si no existe no pasa nada. */
  delete(key: string): Promise<void> {
    this.assertKey(key);
    return this.adapter.delete(key);
  }

  /**
   * Lee un archivo para `GET /files/...`. Solo existe con el adaptador `local`:
   * con S3 las imágenes se piden directo al proveedor.
   * @throws NotFoundException si el adaptador no es local o el archivo no está.
   */
  async readLocal(key: string): Promise<Buffer> {
    if (
      !(this.adapter instanceof LocalStorageAdapter) ||
      !isValidStorageKey(key) ||
      isDocumentKey(key)
    ) {
      throw new NotFoundException('No encontramos ese archivo.');
    }
    const data = await this.adapter.read(key);
    if (!data) throw new NotFoundException('No encontramos ese archivo.');
    return data;
  }

  private assertKey(key: string): void {
    if (!isValidStorageKey(key)) throw new Error('Clave de almacenamiento inválida');
  }
}
