/**
 * Borra a mano los documentos de campañas que ya cumplieron su plazo (ADR 0019):
 * `pnpm --filter api documents:purge`. En la imagen: `node dist/scripts/purge-documents.js`.
 * Correrlo varias veces no hace daño.
 */
import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { loadConfig } from '../config/env';
import { DocumentPurgeService } from '../modules/campaigns/document-purge.service';

async function main(): Promise<void> {
  loadConfig();
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['warn', 'error'] });
  try {
    const { deleted, failed } = await app.get(DocumentPurgeService).run();
    console.log(`Documentos: ${deleted} borrados, ${failed} fallidos.`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  // Solo el tipo: el mensaje de la base puede repetir la URL con la contraseña.
  console.error(`No se pudieron borrar los documentos (${(error as Error).name})`);
  process.exitCode = 1;
});
