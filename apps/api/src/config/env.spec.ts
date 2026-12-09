/**
 * Pruebas de la configuración por variables de entorno (env.ts).
 *
 * Antes estaban en test/env.test.ts con `node:test`. Las pasamos a Jest porque
 * el TypeScript nativo de Node no entiende los decoradores de NestJS, y así todo
 * el equipo usa un solo runner. Se corren con: pnpm --filter api test
 */
import { isOriginAllowed, loadConfig } from './env';

describe('isOriginAllowed (CORS)', () => {
  // Los mismos valores que usa el entorno de pruebas en Render.
  const allowed = ['https://nexoedu-ashen.vercel.app', 'https://nexoedu-*-nexo-edu.vercel.app'];

  it('acepta el dominio exacto del front', () => {
    expect(isOriginAllowed('https://nexoedu-ashen.vercel.app', allowed)).toBe(true);
  });

  it('acepta un preview de nuestro equipo de Vercel', () => {
    expect(isOriginAllowed('https://nexoedu-git-feat-login-nexo-edu.vercel.app', allowed)).toBe(
      true,
    );
  });

  it('rechaza un proyecto de otro equipo de Vercel', () => {
    expect(isOriginAllowed('https://nexoedu-falso.vercel.app', allowed)).toBe(false);
    expect(isOriginAllowed('https://nexoedu-app-otro-equipo.vercel.app', allowed)).toBe(false);
  });

  it('el comodín no acepta puntos ni otros dominios', () => {
    expect(isOriginAllowed('https://nexoedu-a.evil.com-nexo-edu.vercel.app', allowed)).toBe(false);
    expect(isOriginAllowed('https://evil.com', allowed)).toBe(false);
  });

  it('una lista vacía no acepta nada', () => {
    expect(isOriginAllowed('https://nexoedu-ashen.vercel.app', [])).toBe(false);
  });
});

describe('loadConfig (Swagger)', () => {
  const base = { DATABASE_URL: 'postgresql://localhost/test' };

  afterEach(() => jest.restoreAllMocks());

  it('en producción, Swagger sin credenciales queda apagado', () => {
    // loadConfig avisa por consola en este caso; lo callamos para no ensuciar la salida.
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const config = loadConfig({ ...base, NODE_ENV: 'production', SWAGGER_ENABLED: 'true' });
    expect(config.swaggerEnabled).toBe(false);
    expect(console.warn).toHaveBeenCalled();
  });

  it('en producción, Swagger con credenciales queda encendido y protegido', () => {
    const config = loadConfig({
      ...base,
      NODE_ENV: 'production',
      SWAGGER_ENABLED: 'true',
      SWAGGER_USER: 'equipo',
      SWAGGER_PASSWORD: 'una-clave-larga',
    });
    expect(config.swaggerEnabled).toBe(true);
    expect(config.swaggerAuth).toEqual({ user: 'equipo', password: 'una-clave-larga' });
  });

  it('en desarrollo, Swagger puede quedar abierto', () => {
    const config = loadConfig({ ...base, NODE_ENV: 'development' });
    expect(config.swaggerEnabled).toBe(true);
    expect(config.swaggerAuth).toBeNull();
  });
});
