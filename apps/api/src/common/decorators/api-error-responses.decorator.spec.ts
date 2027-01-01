import { describe, expect, it } from 'vitest';
import { ApiErrorBodyDto } from '../filters/api-error-body.dto';
import { ApiErrorResponses } from './api-error-responses.decorator';

// La clave donde @nestjs/swagger guarda las respuestas. El paquete no exporta sus
// constantes, así que va escrita aquí.
const API_RESPONSE = 'swagger/apiResponse';

type Responses = Record<string, { description: string; type: unknown }>;

/** Aplica el decorador a un método de prueba y devuelve las respuestas que quedaron. */
function responsesOf(decorator: MethodDecorator): Responses {
  class Example {
    @decorator
    run(): void {}
  }
  return Reflect.getMetadata(API_RESPONSE, Example.prototype.run) as Responses;
}

describe('ApiErrorResponses', () => {
  it('agrega el 401 por defecto y usa el cuerpo de error', () => {
    const responses = responsesOf(ApiErrorResponses({ 404: 'No existe.' }));

    expect(Object.keys(responses)).toEqual(['401', '404']);
    expect(responses['401'].description).toBe('Falta el token de acceso o ya venció.');
    expect(responses['404']).toMatchObject({ description: 'No existe.', type: ApiErrorBodyDto });
  });

  it('agrega el 429 solo con throttle', () => {
    expect(responsesOf(ApiErrorResponses({}))['429']).toBeUndefined();
    expect(responsesOf(ApiErrorResponses({}, { throttle: true }))['429'].description).toBe(
      'Demasiadas peticiones; espera un momento.',
    );
  });

  it('no agrega el 401 con auth en false', () => {
    const responses = responsesOf(ApiErrorResponses({ 404: 'No existe.' }, { auth: false }));

    expect(Object.keys(responses)).toEqual(['404']);
  });

  it('respeta la descripción propia sobre la de por defecto', () => {
    const responses = responsesOf(
      ApiErrorResponses({ 401: 'Clave errada.', 429: 'Muchos intentos.' }, { throttle: true }),
    );

    expect(responses['401'].description).toBe('Clave errada.');
    expect(responses['429'].description).toBe('Muchos intentos.');
  });
});
