import { timingSafeEqual } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';

/** Ruta donde se publica la documentación interactiva de la API. */
export const SWAGGER_PATH = 'docs';

/**
 * Publica la documentación OpenAPI (Swagger) de la API.
 *
 * - Interfaz interactiva: GET /docs
 * - Especificación en JSON: GET /docs-json (sirve para generar clientes o importarla en Postman)
 *
 * Cada endpoint se documenta con decoradores de @nestjs/swagger en su controlador
 * (@ApiTags, @ApiOkResponse, @ApiProperty en los DTO, etc.).
 *
 * Si se pasan credenciales, /docs y /docs-json piden usuario y contraseña
 * (autenticación básica del navegador). En pruebas se usa así; en producción
 * Swagger va apagado.
 */
export function setupSwagger(
  app: INestApplication,
  auth: { user: string; password: string } | null,
): void {
  if (auth) {
    app.use([`/${SWAGGER_PATH}`, `/${SWAGGER_PATH}-json`], basicAuth(auth.user, auth.password));
  }

  const config = new DocumentBuilder()
    .setTitle('NexoEdu API')
    .setDescription('API de la plataforma educativa multi-institución NexoEdu')
    .setVersion('2.0')
    // Autenticación con token JWT en el header "Authorization: Bearer <token>".
    // Swagger muestra el botón "Authorize" para probar endpoints protegidos.
    .addBearerAuth()
    .addCookieAuth('nx_refresh', { type: 'apiKey', in: 'cookie' }, 'nx_refresh')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup(SWAGGER_PATH, app, document);
}

/**
 * Middleware de autenticación básica (usuario y contraseña) para Swagger.
 * Si las credenciales no coinciden, responde 401 y el navegador muestra su
 * ventana para iniciar sesión.
 */
function basicAuth(user: string, password: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    // El header llega como "Basic <base64 de usuario:contraseña>".
    const header = req.headers.authorization ?? '';
    const [scheme, encoded] = header.split(' ');
    if (scheme === 'Basic' && encoded) {
      const decoded = Buffer.from(encoded, 'base64').toString('utf8');
      const separator = decoded.indexOf(':');
      const givenUser = decoded.slice(0, separator);
      const givenPassword = decoded.slice(separator + 1);
      if (separator >= 0 && safeEqual(givenUser, user) && safeEqual(givenPassword, password)) {
        next();
        return;
      }
    }
    res.setHeader('WWW-Authenticate', 'Basic realm="NexoEdu API docs"');
    res.status(401).send('Autenticación requerida');
  };
}

/**
 * Compara dos textos en tiempo constante, para que nadie pueda adivinar la
 * contraseña midiendo cuánto tarda la respuesta.
 */
function safeEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  return bufferA.length === bufferB.length && timingSafeEqual(bufferA, bufferB);
}
