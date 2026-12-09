// Carga apps/api/.env si existe (desarrollo). En producción las variables vienen del servidor.
import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { isOriginAllowed, loadConfig } from './config/env';
import { SWAGGER_PATH, setupSwagger } from './swagger';

/** Punto de entrada: valida la configuración y levanta el servidor HTTP. */
async function bootstrap(): Promise<void> {
  // Si falta una variable obligatoria, falla aquí con un mensaje claro.
  const config = loadConfig();

  const app = await NestFactory.create(AppModule);

  // CORS: solo los orígenes configurados pueden llamar a la API desde el navegador.
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) => {
      // Peticiones sin origen (curl, health checks, servidor a servidor) se permiten.
      callback(null, !origin || isOriginAllowed(origin, config.corsOrigins));
    },
  });

  // Documentación Swagger en /docs, solo si SWAGGER_ENABLED lo permite
  // (protegida con usuario y contraseña si se definen SWAGGER_USER y SWAGGER_PASSWORD).
  if (config.swaggerEnabled) {
    setupSwagger(app, config.swaggerAuth);
  }

  // Cierra conexiones ordenadamente cuando Docker o Render detienen el contenedor.
  app.enableShutdownHooks();

  // 0.0.0.0 para que el contenedor sea accesible desde fuera.
  await app.listen(config.port, '0.0.0.0');
  console.log(`API escuchando en el puerto ${config.port}`);
  if (config.swaggerEnabled) {
    console.log(`Documentación Swagger en /${SWAGGER_PATH}`);
  }
}

void bootstrap();
