import { timingSafeEqual } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';
import { ApiErrorBodyDto } from './common/filters/api-error-body.dto';

/** Ruta donde se publica la documentación interactiva de la API. */
export const SWAGGER_PATH = 'docs';

/** Introducción que Swagger muestra arriba de todo. Resume `contratos.md` §5 y §6.1. */
const DESCRIPTION = `
API de la plataforma de la Alcaldía de Barranquilla para mantener al día los datos de estudiantes y egresados de las instituciones.

## Autenticación

- \`POST /auth/login\` devuelve un \`accessToken\`. Pégalo en **Authorize** como Bearer.
- Un superadmin con verificación en dos pasos activa recibe primero un \`mfaToken\` y completa el ingreso en \`POST /auth/login/mfa\`.
- El token de renovación va en la cookie \`nx_refresh\` (HttpOnly). La sesión se renueva con \`POST /auth/refresh\`.

## Institución

La institución sale de la membresía del usuario, nunca de un parámetro ni del cuerpo de la petición. La única excepción es el acceso contextual del superadmin (solo lectura, con la cabecera \`X-Tenant-Id\`).

## Paginación

Las listas paginadas reciben \`page\` (desde 1, por defecto 1) y \`pageSize\` (de 1 a 100, por defecto 20) y responden \`{ items, page, pageSize, total }\`. Las que permiten buscar u ordenar usan \`search\` y \`sort\` (\`campo\` ascendente o \`-campo\` descendente).

## Errores

Todos tienen la misma forma: \`{ statusCode, code, message, correlationId, details }\`. El \`message\` va en español y \`details\` es opcional. Al reportar un problema, incluye el \`correlationId\`.

## Fechas y rutas

- Las fechas van en ISO 8601 y en UTC; las fechas sin hora, como \`YYYY-MM-DD\`.
- Las rutas van sin el prefijo \`/api\`: lo quita el proxy del front.
`;

/** Secciones de Swagger, en el orden en que se muestran. El nombre es el de `@ApiTags`. */
const TAGS: ReadonlyArray<[name: string, description: string]> = [
  ['Salud', 'Comprobación de que la API y la base de datos responden.'],
  ['Catálogos', 'Listas para los formularios: documentos, géneros, grados, localidades y barrios.'],
  [
    'Autenticación',
    'Ingreso, sesión, activación de cuentas, contraseñas y verificación en dos pasos.',
  ],
  ['Instituciones', 'Gestión de las instituciones y sus administradores por el superadmin.'],
  ['Mi institución', 'Datos de la institución del usuario y actualización de su contacto.'],
  ['Logo de la institución', 'Carga, consulta y eliminación del logo.'],
  ['Acceso contextual', 'Entrada temporal y de solo lectura del superadmin a una institución.'],
  ['Estudiantes', 'Registro y consulta de estudiantes, y el perfil propio de cada uno.'],
  ['Cargas masivas', 'Importación de estudiantes desde la plantilla oficial.'],
  ['Traslados y retiros', 'Solicitudes y retiros que atiende la institución.'],
  ['Mis trámites', 'Solicitudes de traslado o retiro del estudiante.'],
  ['Consentimiento', 'Política de datos de la institución y su aceptación.'],
  ['Campañas institucionales', 'Campañas que crea y administra cada institución.'],
  ['Campañas distritales', 'Campañas del superadmin para varias instituciones.'],
  [
    'Campañas distritales de la institución',
    'Consulta de las distritales que alcanzan a una institución.',
  ],
  ['Mis campañas', 'Campañas disponibles para el estudiante y sus respuestas.'],
  ['Seguimiento de campañas', 'Avance de cada campaña y su descarga en Excel.'],
  ['Recordatorios de campañas', 'Envío de recordatorios a quienes faltan por responder.'],
  ['Indicadores', 'Indicadores por institución y del distrito.'],
  ['Notificaciones', 'Avisos del usuario dentro de la plataforma.'],
  ['Auditoría', 'Consulta de los registros de acciones sensibles.'],
];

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

  const builder = new DocumentBuilder()
    .setTitle('NexoEdu API')
    .setDescription(DESCRIPTION)
    .setVersion('2.0')
    // Autenticación con token JWT en el header "Authorization: Bearer <token>".
    // Swagger muestra el botón "Authorize" para probar endpoints protegidos.
    .addBearerAuth()
    .addCookieAuth('nx_refresh', { type: 'apiKey', in: 'cookie' }, 'nx_refresh');
  TAGS.forEach(([name, description]) => builder.addTag(name, description));

  // Se registra a mano para que el esquema de error aparezca aunque ningún
  // endpoint lo referencie todavía.
  const document = SwaggerModule.createDocument(app, builder.build(), {
    extraModels: [ApiErrorBodyDto],
  });
  SwaggerModule.setup(SWAGGER_PATH, app, document, {
    // Así el token de "Authorize" no se pierde al recargar la página.
    swaggerOptions: { persistAuthorization: true },
  });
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
