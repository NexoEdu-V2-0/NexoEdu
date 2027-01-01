import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ErrorCode, type ApiErrorBody } from '@nexoedu/shared';

/**
 * Cuerpo de cualquier error de la API, descrito para Swagger.
 *
 * Es una clase solo para la documentación: nadie la instancia. El cuerpo real lo
 * arma `http-exception.filter.ts`, en esta misma carpeta. Implementa el tipo
 * compartido para que, si el contrato cambia, el compilador avise aquí.
 */
export class ApiErrorBodyDto implements ApiErrorBody {
  @ApiProperty({ description: 'Código HTTP de la respuesta.', example: 404 })
  statusCode!: number;

  @ApiProperty({
    description: 'Código estable para que el front decida qué mostrar.',
    enum: Object.values(ErrorCode),
    enumName: 'ErrorCode',
    example: ErrorCode.NOT_FOUND,
  })
  code!: ErrorCode;

  @ApiProperty({
    description: 'Mensaje en español, listo para mostrarle a la persona.',
    example: 'No encontramos ese estudiante.',
  })
  message!: string;

  @ApiProperty({
    description: 'Id para encontrar el error en los logs. Inclúyelo al reportar un problema.',
    format: 'uuid',
    example: '3f2b8c1a-9d4e-4b7a-8f60-2c5d1e9a7b34',
  })
  correlationId!: string;

  // Sin un tipo único: en los errores por campo es una lista y en otros, un objeto.
  @ApiPropertyOptional({
    description:
      'Detalle opcional; su forma depende del código. En los errores por campo es una lista de `{ field, message }`.',
    oneOf: [
      { type: 'array', items: { type: 'object', additionalProperties: true } },
      { type: 'object', additionalProperties: true },
    ],
    example: [{ field: 'documentNumber', message: 'Ya existe un estudiante con ese documento.' }],
  })
  details?: unknown;
}
