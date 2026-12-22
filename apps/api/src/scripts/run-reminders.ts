/**
 * Corre a mano el recordatorio semanal (HU-51): `pnpm --filter api reminders:run`.
 * En la imagen Docker: `node dist/scripts/run-reminders.js`.
 *
 * Vive en src/ (y no en scripts/) porque necesita la inyección de dependencias
 * de Nest, y esa solo funciona con el código compilado.
 */
import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { loadConfig } from '../config/env';
import { WeeklyRemindersService } from '../modules/campaigns/weekly-reminders.service';

async function main(): Promise<void> {
  loadConfig();
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['warn', 'error'] });
  try {
    const result = await app.get(WeeklyRemindersService).run();
    console.log(
      `Recordatorios: ${result.sent} enviados o en cola, ${result.failed} fallidos, ` +
        `${result.alreadyReminded} ya avisados esta semana.`,
    );
    if (result.failed > 0 || result.failedSchools > 0) process.exitCode = 1;
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  // Solo el tipo: el mensaje de la base puede repetir la URL con la contraseña.
  console.error(`No se pudieron correr los recordatorios (${(error as Error).name})`);
  process.exitCode = 1;
});
