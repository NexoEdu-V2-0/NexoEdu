// Carga apps/api/.env si existe (desarrollo). En producción las variables vienen del servidor.
import 'dotenv/config';
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger as PinoNestLogger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { loadConfig } from './config/env';
import { SWAGGER_PATH, setupSwagger } from './swagger';

/** Punto de entrada: valida la configuración y levanta el servidor HTTP. */
async function bootstrap(): Promise<void> {
  // Si falta una variable obligatoria, falla aquí con un mensaje claro.
  const config = loadConfig();

  // bufferLogs guarda los mensajes del arranque hasta que el logger esté puesto,
  // para que también salgan en JSON en producción.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  // Desde aquí todos los `new Logger('X')` de la API escriben con pino (HU-67).
  app.useLogger(app.get(PinoNestLogger));
  const logger = new Logger('Bootstrap');
  config.warnings.forEach((warning) => logger.warn(warning));

  // helmet, trust proxy, CORS, validación y formato de errores (HU-12).
  configureApp(app, config);

  // Documentación Swagger en /docs, solo si SWAGGER_ENABLED lo permite
  // (protegida con usuario y contraseña si se definen SWAGGER_USER y SWAGGER_PASSWORD).
  if (config.swaggerEnabled) {
    setupSwagger(app, config.swaggerAuth);
  }

  // Cierra conexiones ordenadamente cuando Docker o Render detienen el contenedor.
  app.enableShutdownHooks();

  // 0.0.0.0 para que el contenedor sea accesible desde fuera.
  await app.listen(config.port, '0.0.0.0');
  logger.log(`API escuchando en el puerto ${config.port}`);
  if (config.swaggerEnabled) {
    logger.log(`Documentación Swagger en /${SWAGGER_PATH}`);
  }
}

void bootstrap();
