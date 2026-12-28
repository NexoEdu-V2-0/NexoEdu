import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { createValidationPipe } from './common/pipes/validation.pipe';
import { proxyClientIp } from './common/proxy/proxy-client-ip';
import { isOriginAllowed, type AppConfig } from './config/env';

/**
 * Aplica las protecciones globales de la API (HU-12).
 *
 * Vive aparte de main.ts para que las pruebas levanten la app con exactamente
 * la misma configuración que corre en Render y en la Alcaldía.
 *
 * @param app aplicación de Nest sobre Express.
 * @param config configuración ya validada (loadConfig).
 */
export function configureApp(app: NestExpressApplication, config: AppConfig): void {
  // Cabeceras de seguridad (no dejar cargar la API en iframes ajenos, no
  // adivinar tipos de archivo, HSTS…).
  app.use(helmet());

  // Detrás de Render, Vercel o Nginx la IP que ve Express es la del proxy.
  // Con esto lee la del usuario, que es la que usan el límite de peticiones y la auditoría.
  app.set('trust proxy', config.trustProxy);
  // Por Vercel no basta con contar proxies: ahí la IP llega junto con una clave.
  if (config.proxySecret) {
    app.use(proxyClientIp(config.proxySecret));
  }

  // CORS: solo los orígenes configurados pueden llamar a la API desde el navegador.
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) => {
      // Peticiones sin origen (curl, health checks, servidor a servidor) se permiten.
      callback(null, !origin || isOriginAllowed(origin, config.corsOrigins));
    },
    // Para que el navegador mande y reciba la cookie de sesión (nx_refresh).
    credentials: true,
  });

  app.useGlobalPipes(createValidationPipe());
}
