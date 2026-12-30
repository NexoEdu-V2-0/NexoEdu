/**
 * Pruebas de la configuración por variables de entorno (env.ts).
 *
 * Antes estaban en test/env.test.ts con `node:test`, que no entiende los
 * decoradores de NestJS. Pasaron por Jest y hoy corren con Vitest, el mismo
 * runner de la web (ver vitest.config.ts). Se corren con: pnpm --filter api test
 */
import { describe, expect, it } from 'vitest';
import {
  isOriginAllowed,
  loadAuthConfig,
  loadConfig,
  loadLogConfig,
  loadMfaConfig,
  loadAlertsConfig,
  loadMailConfig,
  loadMigrationConfig,
  loadRedisUrl,
  loadSeedConfig,
  loadStorageConfig,
  loadTenantDbConfig,
  loadThrottleConfig,
} from './env';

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
  const base = {
    DATABASE_URL: 'postgresql://localhost/test',
    JWT_ACCESS_SECRET: 'example-for-swagger-unit-tests-only',
    MFA_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  };

  it('en producción, Swagger sin credenciales queda apagado', () => {
    const config = loadConfig({ ...base, NODE_ENV: 'production', SWAGGER_ENABLED: 'true' });
    expect(config.swaggerEnabled).toBe(false);
    // El aviso no sale aquí: main.ts lo escribe con el logger.
    expect(config.warnings).toEqual([expect.stringContaining('Swagger queda apagado')]);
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

describe('loadAuthConfig', () => {
  const secret = 'test-secret-used-by-unit-tests-only';

  it('exige un secreto largo y rechaza el ejemplo en producción', () => {
    expect(() => loadAuthConfig({ JWT_ACCESS_SECRET: 'corto' })).toThrow('JWT_ACCESS_SECRET');
    expect(() =>
      loadAuthConfig({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'local-only-nexoedu-example-change-before-deploy',
      }),
    ).toThrow('JWT_ACCESS_SECRET');
  });

  it('activa la cookie segura por defecto y solo permite apagarla fuera de producción', () => {
    expect(loadAuthConfig({ JWT_ACCESS_SECRET: secret }).cookieSecure).toBe(true);
    expect(loadAuthConfig({ JWT_ACCESS_SECRET: secret, COOKIE_SECURE: 'false' }).cookieSecure).toBe(
      false,
    );
    expect(() =>
      loadAuthConfig({ NODE_ENV: 'production', JWT_ACCESS_SECRET: secret, COOKIE_SECURE: 'false' }),
    ).toThrow('COOKIE_SECURE');
  });

  it('rechaza tiempos de vida inválidos', () => {
    expect(() =>
      loadAuthConfig({ JWT_ACCESS_SECRET: secret, JWT_ACCESS_TTL_SECONDS: '0' }),
    ).toThrow('JWT_ACCESS_TTL_SECONDS');
    expect(() =>
      loadAuthConfig({ JWT_ACCESS_SECRET: secret, REFRESH_TOKEN_TTL_DAYS: '1.5' }),
    ).toThrow('REFRESH_TOKEN_TTL_DAYS');
  });
});

describe('loadMfaConfig', () => {
  const key = Buffer.alloc(32, 7).toString('base64');

  it('fuera de producción arranca sin configurar nada', () => {
    const config = loadMfaConfig({});
    expect(config.issuer).toBe('NexoEdu');
    expect(config.encryptionKey).toHaveLength(32);
  });

  it('en producción exige una llave propia', () => {
    expect(() => loadMfaConfig({ NODE_ENV: 'production' })).toThrow('MFA_ENCRYPTION_KEY');
    expect(() =>
      loadMfaConfig({ NODE_ENV: 'production', MFA_ENCRYPTION_KEY: 'CHANGE_ME_mfa' }),
    ).toThrow('MFA_ENCRYPTION_KEY');
    const config = loadMfaConfig({ NODE_ENV: 'production', MFA_ENCRYPTION_KEY: key });
    expect(config.encryptionKey.toString('base64')).toBe(key);
  });

  it('rechaza llaves que no sean 32 bytes en base64 y un emisor vacío', () => {
    for (const bad of [Buffer.alloc(16).toString('base64'), 'x'.repeat(44), `${key} extra`]) {
      expect(() => loadMfaConfig({ MFA_ENCRYPTION_KEY: bad })).toThrow('MFA_ENCRYPTION_KEY');
    }
    expect(() => loadMfaConfig({ MFA_ISSUER: '  ' })).toThrow('MFA_ISSUER');
  });
});

describe('loadConfig (proxy y límites)', () => {
  const base = {
    DATABASE_URL: 'postgresql://localhost/test',
    JWT_ACCESS_SECRET: 'example-for-proxy-unit-tests-only-32',
  };

  it('sin variables usa un proxy y los límites por defecto', () => {
    const config = loadConfig(base);
    expect(config.trustProxy).toBe(1);
    expect(config.throttle).toEqual({ loginPerMinute: 5, sensitivePerMinute: 10 });
  });

  it('lee TRUST_PROXY y los THROTTLE_* del entorno', () => {
    const config = loadConfig({
      ...base,
      TRUST_PROXY: '0',
      THROTTLE_LOGIN_PER_MINUTE: '3',
      THROTTLE_SENSITIVE_PER_MINUTE: '20',
    });
    expect(config.trustProxy).toBe(0);
    expect(config.throttle).toEqual({ loginPerMinute: 3, sensitivePerMinute: 20 });
  });

  it('PROXY_SHARED_SECRET es opcional y no acepta claves cortas', () => {
    const secret = 'clave-ficticia-solo-para-pruebas-0001';

    expect(loadConfig(base).proxySecret).toBeNull();
    expect(loadConfig({ ...base, PROXY_SHARED_SECRET: secret }).proxySecret).toBe(secret);
    expect(() => loadConfig({ ...base, PROXY_SHARED_SECRET: 'corta' })).toThrow(
      'PROXY_SHARED_SECRET',
    );
  });

  it('falla con un límite que no es un entero positivo', () => {
    expect(() => loadConfig({ ...base, THROTTLE_LOGIN_PER_MINUTE: '0' })).toThrow(
      'THROTTLE_LOGIN_PER_MINUTE',
    );
    expect(() => loadThrottleConfig({ THROTTLE_SENSITIVE_PER_MINUTE: 'diez' })).toThrow();
  });
});

describe('loadTenantDbConfig', () => {
  const base = { DATABASE_URL: 'postgresql://u:p@localhost:6543/db' };

  it('usa 2 conexiones y 20 colegios en caché si no se definen', () => {
    expect(loadTenantDbConfig(base)).toEqual({
      databaseUrl: base.DATABASE_URL,
      poolMax: 2,
      clientCacheSize: 20,
    });
  });

  it('lee los valores de las variables', () => {
    const config = loadTenantDbConfig({
      ...base,
      TENANT_DB_POOL_MAX: '3',
      TENANT_CLIENT_CACHE_SIZE: '50',
    });
    expect(config).toMatchObject({ poolMax: 3, clientCacheSize: 50 });
  });

  it('rechaza valores que no son enteros mayores que cero', () => {
    expect(() => loadTenantDbConfig({ ...base, TENANT_DB_POOL_MAX: '0' })).toThrow();
    expect(() => loadTenantDbConfig({ ...base, TENANT_CLIENT_CACHE_SIZE: 'diez' })).toThrow();
  });

  it('exige DATABASE_URL', () => {
    expect(() => loadTenantDbConfig({})).toThrow(/DATABASE_URL/);
  });
});

describe('loadMailConfig', () => {
  it('en desarrollo usa console y el front local, sin enmascarar', () => {
    expect(loadMailConfig({})).toEqual({
      provider: 'console',
      from: 'NexoEdu <no-reply@nexoedu.local>',
      smtp: { host: 'localhost', port: 1025 },
      brevoApiKey: undefined,
      dailyLimit: 300,
      webBaseUrl: 'http://localhost:3000',
      hideConsoleContent: false,
    });
  });

  it('quita la barra final de WEB_BASE_URL para no armar enlaces con //', () => {
    const config = loadMailConfig({ WEB_BASE_URL: 'https://nexoedu.example.co/' });
    expect(config.webBaseUrl).toBe('https://nexoedu.example.co');
  });

  it('en producción exige WEB_BASE_URL y enmascara los correos', () => {
    expect(() => loadMailConfig({ NODE_ENV: 'production' })).toThrow(/WEB_BASE_URL/);
    const config = loadMailConfig({ NODE_ENV: 'production', WEB_BASE_URL: 'https://a.co' });
    expect(config.hideConsoleContent).toBe(true);
  });

  it('rechaza URLs que no son http(s) y proveedores que aún no existen', () => {
    expect(() => loadMailConfig({ WEB_BASE_URL: 'javascript:alert(1)' })).toThrow(/http/);
    expect(() => loadMailConfig({ WEB_BASE_URL: 'no es url' })).toThrow(/WEB_BASE_URL/);
    expect(() => loadMailConfig({ MAIL_PROVIDER: 'sendgrid' })).toThrow(/MAIL_PROVIDER/);
  });

  it('lee el servidor SMTP y el límite diario', () => {
    const config = loadMailConfig({
      MAIL_PROVIDER: 'smtp',
      SMTP_HOST: 'mailpit',
      SMTP_PORT: '2525',
      MAIL_DAILY_LIMIT: '50',
    });
    expect(config).toMatchObject({
      provider: 'smtp',
      smtp: { host: 'mailpit', port: 2525 },
      dailyLimit: 50,
    });
    expect(() => loadMailConfig({ MAIL_DAILY_LIMIT: '0' })).toThrow(/MAIL_DAILY_LIMIT/);
    expect(() => loadMailConfig({ SMTP_PORT: 'abc' })).toThrow(/SMTP_PORT/);
  });

  it('con brevo exige MAIL_FROM y BREVO_API_KEY', () => {
    const base = { MAIL_PROVIDER: 'brevo' };
    expect(() => loadMailConfig(base)).toThrow(/MAIL_FROM/);
    expect(() => loadMailConfig({ ...base, MAIL_FROM: 'a@b.co' })).toThrow(/BREVO_API_KEY/);
    const config = loadMailConfig({
      ...base,
      MAIL_FROM: 'NexoEdu <a@b.co>',
      BREVO_API_KEY: ' key ',
    });
    expect(config).toMatchObject({
      provider: 'brevo',
      from: 'NexoEdu <a@b.co>',
      brevoApiKey: 'key',
    });
  });
});

describe('loadConfig (carga masiva)', () => {
  const base = {
    DATABASE_URL: 'postgresql://localhost/test',
    JWT_ACCESS_SECRET: 'example-for-import-unit-tests-only-32',
  };

  it('sin variables usa 5000 filas y 5 MB', () => {
    expect(loadConfig(base).imports).toEqual({ maxRows: 5000, maxFileMb: 5 });
  });

  it('lee IMPORT_MAX_ROWS e IMPORT_MAX_FILE_MB', () => {
    const config = loadConfig({ ...base, IMPORT_MAX_ROWS: '100', IMPORT_MAX_FILE_MB: '2' });
    expect(config.imports).toEqual({ maxRows: 100, maxFileMb: 2 });
  });

  it('falla con un límite que no es un entero positivo', () => {
    expect(() => loadConfig({ ...base, IMPORT_MAX_ROWS: '0' })).toThrow('IMPORT_MAX_ROWS');
  });
});

describe('loadAlertsConfig', () => {
  it('usa los valores por defecto y deja las alertas apagadas sin correo', () => {
    expect(loadAlertsConfig({})).toEqual({
      emailTo: undefined,
      windowMinutes: 10,
      failedLoginThreshold: 20,
      crossTenantThreshold: 5,
      serverErrorThreshold: 10,
      mailFailedThreshold: 3,
    });
  });

  it('lee el correo en minúsculas y sin espacios, y los umbrales', () => {
    const config = loadAlertsConfig({
      ALERT_EMAIL_TO: ' Equipo@NexoEdu.co ',
      ALERT_WINDOW_MINUTES: '5',
      ALERT_FAILED_LOGIN_THRESHOLD: '7',
      ALERT_CROSS_TENANT_THRESHOLD: '2',
      ALERT_SERVER_ERROR_THRESHOLD: '4',
      ALERT_MAIL_FAILED_THRESHOLD: '1',
    });
    expect(config).toEqual({
      emailTo: 'equipo@nexoedu.co',
      windowMinutes: 5,
      failedLoginThreshold: 7,
      crossTenantThreshold: 2,
      serverErrorThreshold: 4,
      mailFailedThreshold: 1,
    });
  });

  it('trata un correo en blanco como apagado y rechaza umbrales menores a 1', () => {
    expect(loadAlertsConfig({ ALERT_EMAIL_TO: '   ' }).emailTo).toBeUndefined();
    expect(() => loadAlertsConfig({ ALERT_WINDOW_MINUTES: '0' })).toThrow(/ALERT_WINDOW_MINUTES/);
    expect(() => loadAlertsConfig({ ALERT_SERVER_ERROR_THRESHOLD: 'x' })).toThrow(
      /ALERT_SERVER_ERROR_THRESHOLD/,
    );
  });
});

describe('loadStorageConfig', () => {
  const secret = 'un-secreto-de-prueba-con-mas-de-32-caracteres';

  it('fuera de producción usa local por defecto', () => {
    expect(loadStorageConfig({})).toMatchObject({ provider: 'local', signedUrlTtlMinutes: 60 });
  });

  it('en producción exige STORAGE_PROVIDER y rechaza uno desconocido', () => {
    expect(() => loadStorageConfig({ NODE_ENV: 'production' })).toThrow(/STORAGE_PROVIDER/);
    expect(() => loadStorageConfig({ STORAGE_PROVIDER: 'disco' })).toThrow(/no existe/);
  });

  it('con s3 exige la dirección y las llaves, y completa región y bucket', () => {
    const env = {
      NODE_ENV: 'production',
      STORAGE_PROVIDER: 's3',
      S3_ENDPOINT: 'https://proyecto.example.com/storage/v1/s3',
      S3_ACCESS_KEY_ID: 'clave-de-prueba',
      S3_SECRET_ACCESS_KEY: 'secreto-de-prueba',
    };
    for (const name of ['S3_ENDPOINT', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY']) {
      expect(() => loadStorageConfig({ ...env, [name]: ' ' })).toThrow(
        `Falta la variable de entorno ${name} (STORAGE_PROVIDER=s3)`,
      );
    }
    expect(loadStorageConfig(env)).toMatchObject({
      provider: 's3',
      s3: { endpoint: env.S3_ENDPOINT, region: 'us-east-1', bucket: 'campaign-images' },
    });
  });

  it('con local en producción exige un secreto propio de 32 caracteres o más', () => {
    const production = { NODE_ENV: 'production', STORAGE_PROVIDER: 'local' };
    expect(() => loadStorageConfig(production)).toThrow(/STORAGE_SIGNING_SECRET/);
    expect(() => loadStorageConfig({ ...production, STORAGE_SIGNING_SECRET: 'corto' })).toThrow(
      /STORAGE_SIGNING_SECRET/,
    );
    expect(loadStorageConfig({ ...production, STORAGE_SIGNING_SECRET: secret })).toMatchObject({
      localDir: '/data/uploads',
    });
  });
});

describe('valores de ejemplo en producción (HU-75)', () => {
  const localDb = 'postgresql://nexoedu:nexoedu@localhost:5432/nexoedu';
  const placeholderDb = 'postgresql://nexoedu_runtime:CHANGE_ME_runtime@db:5432/nexoedu';
  const ownDb = 'postgresql://nexoedu_runtime:clave-propia@db:5432/nexoedu';
  const ownJwt = 'un-secreto-propio-solo-para-pruebas-unitarias';
  const ownSecrets = {
    JWT_ACCESS_SECRET: ownJwt,
    MFA_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  };

  // Cada fila: variable, valor de ejemplo, valor propio y quién la lee.
  const cases: [string, string, string, (env: NodeJS.ProcessEnv) => unknown][] = [
    ['DATABASE_URL', localDb, ownDb, (env) => loadConfig({ ...ownSecrets, ...env })],
    ['DATABASE_URL', placeholderDb, ownDb, loadTenantDbConfig],
    ['DIRECT_URL', localDb, ownDb, loadMigrationConfig],
    ['DIRECT_URL', placeholderDb, ownDb, loadSeedConfig],
    [
      'SEED_SUPERADMIN_PASSWORD',
      'CHANGE_ME_superadmin',
      'clave-propia',
      (env) =>
        loadSeedConfig({ DIRECT_URL: ownDb, SEED_SUPERADMIN_EMAIL: 'admin@ejemplo.co', ...env }),
    ],
    ['JWT_ACCESS_SECRET', 'CHANGE_ME_'.repeat(4), ownJwt, loadAuthConfig],
    [
      'REDIS_URL',
      'redis://:CHANGE_ME_redis@redis:6379',
      'redis://:propia@redis:6379',
      loadRedisUrl,
    ],
    [
      'BREVO_API_KEY',
      'CHANGE_ME_brevo',
      'clave-propia',
      (env) =>
        loadMailConfig({
          MAIL_PROVIDER: 'brevo',
          MAIL_FROM: 'NexoEdu <no-reply@ejemplo.co>',
          WEB_BASE_URL: 'https://ejemplo.co',
          ...env,
        }),
    ],
    [
      'STORAGE_SIGNING_SECRET',
      'local-only-nexoedu-storage-secret-change-before-deploy',
      ownJwt,
      (env) => loadStorageConfig({ STORAGE_PROVIDER: 'local', ...env }),
    ],
  ];

  it.each(cases)('%s rechaza "%s" y acepta uno propio', (name, example, own, load) => {
    expect(() => load({ NODE_ENV: 'production', [name]: example })).toThrow(
      `${name} tiene un valor de ejemplo`,
    );
    expect(() => load({ NODE_ENV: 'production', [name]: own })).not.toThrow();
  });

  it.each(cases)('%s acepta "%s" fuera de producción', (name, example, _own, load) => {
    expect(() => load({ NODE_ENV: 'development', [name]: example })).not.toThrow();
  });

  it('el error no muestra el valor de la variable', () => {
    const load = () => loadMigrationConfig({ NODE_ENV: 'production', DIRECT_URL: placeholderDb });
    expect(load).toThrow(/^(?!.*runtime).*$/);
  });

  it('Redis sigue siendo opcional en producción', () => {
    expect(loadRedisUrl({ NODE_ENV: 'production' })).toBeUndefined();
  });
});

describe('loadLogConfig', () => {
  it('usa info y salida legible por defecto', () => {
    expect(loadLogConfig({})).toEqual({ level: 'info', pretty: true });
  });

  it('en producción respeta LOG_LEVEL y escribe JSON', () => {
    expect(loadLogConfig({ NODE_ENV: 'production', LOG_LEVEL: 'warn' })).toEqual({
      level: 'warn',
      pretty: false,
    });
  });

  it('rechaza un nivel que no existe', () => {
    expect(() => loadLogConfig({ LOG_LEVEL: 'verbose' })).toThrow('LOG_LEVEL');
  });
});
