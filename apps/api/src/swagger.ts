import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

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
 */
export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('NexoEdu API')
    .setDescription('API de la plataforma educativa multi-institución NexoEdu')
    .setVersion('2.0')
    // Autenticación con token JWT en el header "Authorization: Bearer <token>".
    // Swagger muestra el botón "Authorize" para probar endpoints protegidos.
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup(SWAGGER_PATH, app, document);
}
