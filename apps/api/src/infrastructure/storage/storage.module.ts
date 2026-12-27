import { Module } from '@nestjs/common';
import { loadStorageConfig } from '../../config/env';
import { LocalStorageAdapter } from './adapters/local-storage.adapter';
import { S3StorageAdapter } from './adapters/s3-storage.adapter';
import { FilesController } from './files.controller';
import { StorageService } from './storage.service';
import type { StorageAdapter } from './storage.types';

/**
 * Elige el adaptador según `STORAGE_PROVIDER`.
 * loadStorageConfig ya garantiza los datos que pide cada proveedor.
 */
function createAdapter(config = loadStorageConfig()): StorageAdapter {
  // `s3` solo viene cuando STORAGE_PROVIDER=s3.
  if (config.s3) {
    return new S3StorageAdapter({ ...config.s3, ttlMinutes: config.signedUrlTtlMinutes });
  }
  return new LocalStorageAdapter(config.localDir, config.signingSecret, config.signedUrlTtlMinutes);
}

/** Almacenamiento de archivos (ADR 0012): cualquier módulo importa este y usa `StorageService`. */
@Module({
  controllers: [FilesController],
  providers: [{ provide: StorageService, useFactory: () => new StorageService(createAdapter()) }],
  exports: [StorageService],
})
export class StorageModule {}
