/**
 * Pruebas de la configuración por variables de entorno (src/config/env.ts).
 *
 * Usan el runner de pruebas que trae Node (`node:test`), sin dependencias extra.
 * Se corren con: pnpm --filter api test
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { isOriginAllowed, loadConfig } from '../src/config/env.ts';

describe('isOriginAllowed (CORS)', () => {
  // Los mismos valores que usa el entorno de pruebas en Render.
  const allowed = ['https://nexoedu-ashen.vercel.app', 'https://nexoedu-*-nexo-edu.vercel.app'];

  test('acepta el dominio exacto del front', () => {
    assert.equal(isOriginAllowed('https://nexoedu-ashen.vercel.app', allowed), true);
  });

  test('acepta un preview de nuestro equipo de Vercel', () => {
    assert.equal(
      isOriginAllowed('https://nexoedu-git-feat-login-nexo-edu.vercel.app', allowed),
      true,
    );
  });

  test('rechaza un proyecto de otro equipo de Vercel', () => {
    assert.equal(isOriginAllowed('https://nexoedu-falso.vercel.app', allowed), false);
    assert.equal(isOriginAllowed('https://nexoedu-app-otro-equipo.vercel.app', allowed), false);
  });

  test('el comodín no acepta puntos ni otros dominios', () => {
    assert.equal(isOriginAllowed('https://nexoedu-a.evil.com-nexo-edu.vercel.app', allowed), false);
    assert.equal(isOriginAllowed('https://evil.com', allowed), false);
  });

  test('una lista vacía no acepta nada', () => {
    assert.equal(isOriginAllowed('https://nexoedu-ashen.vercel.app', []), false);
  });
});

describe('loadConfig (Swagger)', () => {
  const base = { DATABASE_URL: 'postgresql://localhost/test' };

  test('en producción, Swagger sin credenciales queda apagado', () => {
    const config = loadConfig({ ...base, NODE_ENV: 'production', SWAGGER_ENABLED: 'true' });
    assert.equal(config.swaggerEnabled, false);
  });

  test('en producción, Swagger con credenciales queda encendido y protegido', () => {
    const config = loadConfig({
      ...base,
      NODE_ENV: 'production',
      SWAGGER_ENABLED: 'true',
      SWAGGER_USER: 'equipo',
      SWAGGER_PASSWORD: 'una-clave-larga',
    });
    assert.equal(config.swaggerEnabled, true);
    assert.deepEqual(config.swaggerAuth, { user: 'equipo', password: 'una-clave-larga' });
  });

  test('en desarrollo, Swagger puede quedar abierto', () => {
    const config = loadConfig({ ...base, NODE_ENV: 'development' });
    assert.equal(config.swaggerEnabled, true);
    assert.equal(config.swaggerAuth, null);
  });
});
