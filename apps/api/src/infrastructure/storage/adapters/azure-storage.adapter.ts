import { BlobSASPermissions, BlobServiceClient, type ContainerClient } from '@azure/storage-blob';
import type { StorageAdapter } from '../storage.types';

/**
 * Guarda los archivos en un contenedor privado de Azure Blob Storage. Es el ÚNICO
 * archivo del repo que importa `@azure/storage-blob` (ADR 0012).
 */
export class AzureStorageAdapter implements StorageAdapter {
  private readonly container: ContainerClient;

  constructor(
    connectionString: string,
    containerName: string,
    private readonly ttlMinutes: number,
  ) {
    this.container =
      BlobServiceClient.fromConnectionString(connectionString).getContainerClient(containerName);
  }

  /** Sube el archivo con su tipo de contenido. */
  async put(key: string, data: Buffer, contentType: string): Promise<void> {
    await this.container
      .getBlockBlobClient(key)
      .uploadData(data, { blobHTTPHeaders: { blobContentType: contentType } });
  }

  /** SAS de solo lectura para ese único blob; el contenedor sigue sin acceso público. */
  getSignedUrl(key: string): Promise<string> {
    return this.container.getBlobClient(key).generateSasUrl({
      permissions: BlobSASPermissions.parse('r'),
      expiresOn: new Date(Date.now() + this.ttlMinutes * 60_000),
    });
  }

  /** Borra el blob si existe. */
  async delete(key: string): Promise<void> {
    await this.container.getBlobClient(key).deleteIfExists();
  }
}
