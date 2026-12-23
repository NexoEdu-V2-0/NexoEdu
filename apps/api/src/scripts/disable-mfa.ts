/**
 * Soporte: quita el MFA de un superadmin que perdió el celular (HU-17).
 * Local: `pnpm --filter api mfa:disable <correo>`.
 * En la imagen Docker: `node dist/scripts/disable-mfa.js <correo>`.
 *
 * No hay endpoint a propósito: solo puede correrlo quien ya tiene acceso al
 * servidor, y queda en la auditoría.
 */
import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { loadConfig } from '../config/env';
import { MfaService } from '../core/auth/mfa.service';

async function main(): Promise<void> {
  const email = process.argv[2];
  if (!email) {
    console.error('Uso: mfa:disable <correo del superadmin>');
    process.exitCode = 1;
    return;
  }
  loadConfig();
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['warn', 'error'] });
  try {
    if (await app.get(MfaService).disableByEmail(email)) {
      console.log(
        'MFA desactivado y sesiones cerradas. Puede entrar con la contraseña y configurarlo de nuevo.',
      );
    } else {
      console.error('No hay un superadmin con ese correo. No se cambió nada.');
      process.exitCode = 1;
    }
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  // Solo el tipo: el mensaje de la base puede repetir la URL con la contraseña.
  console.error(`No se pudo desactivar el MFA (${(error as Error).name})`);
  process.exitCode = 1;
});
