import { describe, expect, it } from 'vitest';
import { ImportsController } from './imports.controller';

/** Metadato que deja `@Throttle` (y por tanto `@SensitiveThrottle`) en la ruta. */
const LIMIT_KEY = 'THROTTLER:LIMITdefault';

describe('ImportsController', () => {
  it('limita las peticiones a la descarga de errores (HU-12)', () => {
    // El 429 del decorador ya se prueba en app.setup.spec.ts; aquí basta con
    // asegurar que nadie se lo quite a esta ruta.
    const handler = Object.getOwnPropertyDescriptor(ImportsController.prototype, 'errorsXlsx')
      ?.value as object;
    expect(Reflect.getMetadata(LIMIT_KEY, handler)).toBeDefined();
  });
});
