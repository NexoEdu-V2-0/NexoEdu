/**
 * Lectura y validación de variables de entorno de la API.
 *
 * Toda la configuración que cambia entre entornos (local, Render, Alcaldía)
 * entra por aquí. Si falta algo obligatorio, la API no arranca y lo dice claro.
 */

const EXAMPLE_JWT_SECRET = 'local-only-nexoedu-example-change-before-deploy';

/** Configuración de JWT y de la cookie de renovación. */
export interface AuthConfig {
  jwtAccessSecret: string;
  jwtIssuer: string;
  jwtAudience: string;
  jwtAccessTtlSeconds: number;
  refreshTokenTtlDays: number;
  cookieSecure: boolean;
}

/** Configuración ya validada que usa el resto de la aplicación. */
export interface AppConfig {
  /** Puerto HTTP donde escucha la API. */
  port: number;
  auth: AuthConfig;
  /** URL de PostgreSQL que usa la API en ejecución. */
  databaseUrl: string;
  /** Orígenes permitidos por CORS (pueden incluir `*` como comodín). */
  corsOrigins: string[];
  /** Si se publica la documentación Swagger en /docs. */
  swaggerEnabled: boolean;
  /**
   * Usuario y contraseña para entrar a Swagger (autenticación básica).
   * Si es `null`, Swagger queda abierto (solo se permite fuera de producción).
   */
  swaggerAuth: { user: string; password: string } | null;
  /**
   * Cuántos proxies hay delante de la API (Render, Vercel o el Nginx de la
   * Alcaldía). Express lo usa para leer la IP real del usuario.
   */
  trustProxy: number;
  /** Límites de peticiones por minuto (HU-12). */
  throttle: ThrottleConfig;
}

/** Límites de peticiones por minuto que se pueden cambiar por entorno. */
export interface ThrottleConfig {
  /** Intentos de login por minuto para una misma IP y correo. */
  loginPerMinute: number;
  /** Peticiones por minuto a endpoints sensibles (recuperar, activar, importar…). */
  sensitivePerMinute: number;
}

/**
 * Lee un entero positivo (o cero si se permite) de una variable de entorno.
 * @throws Error si el valor no es un entero válido.
 */
function readInteger(env: NodeJS.ProcessEnv, name: string, fallback: number, min: number): number {
  const raw = env[name];
  const value = raw === undefined || raw.trim() === '' ? fallback : Number(raw);
  if (!Number.isInteger(value) || value < min) {
    throw new Error(`${name} no es un número válido: "${raw}"`);
  }
  return value;
}

/**
 * Lee solo los límites de peticiones. Va aparte de loadConfig porque los
 * decoradores de throttling la consultan en cada petición y no necesitan
 * (ni deben exigir) DATABASE_URL.
 * @throws Error si algún límite no es un entero mayor que cero.
 */
export function loadThrottleConfig(env: NodeJS.ProcessEnv = process.env): ThrottleConfig {
  return {
    loginPerMinute: readInteger(env, 'THROTTLE_LOGIN_PER_MINUTE', 5, 1),
    sensitivePerMinute: readInteger(env, 'THROTTLE_SENSITIVE_PER_MINUTE', 10, 1),
  };
}

/**
 * Lee las variables de entorno y devuelve la configuración validada.
 * @throws Error si falta una variable obligatoria o tiene un valor inválido.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('Falta la variable de entorno DATABASE_URL');
  }

  // Si no se define PORT usamos 3001 para no chocar con el front (3000).
  const port = Number(env.PORT ?? 3001);
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(`PORT no es un número válido: "${env.PORT}"`);
  }

  // "a, b ,c" -> ["a", "b", "c"], ignorando entradas vacías.
  const corsOrigins = (env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  // Swagger: se decide con SWAGGER_ENABLED. Si no se define, se publica en
  // desarrollo y se oculta en producción (para no exponer las rutas internas).
  let swaggerEnabled =
    env.SWAGGER_ENABLED !== undefined
      ? env.SWAGGER_ENABLED === 'true'
      : env.NODE_ENV !== 'production';

  // Credenciales de Swagger: se usan solo si vienen las dos.
  const swaggerUser = env.SWAGGER_USER?.trim() ?? '';
  const swaggerPassword = env.SWAGGER_PASSWORD ?? '';
  const swaggerAuth =
    swaggerUser && swaggerPassword ? { user: swaggerUser, password: swaggerPassword } : null;

  // Seguridad (OWASP A02): en producción Swagger nunca queda abierto a cualquiera.
  // Si está encendido pero sin usuario y contraseña, lo apagamos en vez de exponerlo.
  if (swaggerEnabled && !swaggerAuth && env.NODE_ENV === 'production') {
    console.warn(
      'SWAGGER_ENABLED=true sin SWAGGER_USER y SWAGGER_PASSWORD: Swagger queda apagado en producción.',
    );
    swaggerEnabled = false;
  }

  // Por defecto confiamos en un proxy (Render, Vercel o Nginx). Con 0 la API
  // usaría la IP de la conexión directa, que es lo correcto sin proxy delante.
  const trustProxy = readInteger(env, 'TRUST_PROXY', 1, 0);

  return {
    port,
    databaseUrl,
    corsOrigins,
    swaggerEnabled,
    swaggerAuth,
    trustProxy,
    throttle: loadThrottleConfig(env),
    auth: loadAuthConfig(env),
  };
}

/**
 * Indica si un origen está permitido por la lista de CORS.
 *
 * Un `*` en la lista acepta SOLO letras, números y guiones (un trozo de un
 * subdominio). Por ejemplo `https://nexoedu-*-nexo-edu.vercel.app` acepta los
 * previews de nuestro equipo de Vercel, pero no `https://evil.com/x.vercel.app`
 * ni subdominios con puntos. Así un comodín no abre la puerta a sitios ajenos
 * (OWASP A01).
 */
export function isOriginAllowed(origin: string, allowed: string[]): boolean {
  return allowed.some((pattern) => {
    // 1. Escapamos los caracteres especiales de regex para tomarlos literal.
    // 2. Cambiamos cada `*` por "una o más letras, números o guiones".
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-z0-9-]+');
    // Comparamos sin distinguir mayúsculas: los dominios no las distinguen.
    return new RegExp(`^${escaped}$`, 'i').test(origin);
  });
}

function positiveInteger(value: string | undefined, fallback: number, name: string): number {
  const number = Number(value ?? fallback);
  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new Error(name + ' debe ser un entero positivo');
  }
  return number;
}

/** Lee la configuración de autenticación. Lanza si el secreto o las opciones son inválidos. */
export function loadAuthConfig(env: NodeJS.ProcessEnv = process.env): AuthConfig {
  const jwtAccessSecret = env.JWT_ACCESS_SECRET ?? '';
  if (
    jwtAccessSecret.trim().length < 32 ||
    (env.NODE_ENV === 'production' && jwtAccessSecret === EXAMPLE_JWT_SECRET)
  ) {
    throw new Error('JWT_ACCESS_SECRET debe tener al menos 32 caracteres y ser propio del entorno');
  }

  const jwtIssuer = (env.JWT_ISSUER ?? 'nexoedu-api').trim();
  const jwtAudience = (env.JWT_AUDIENCE ?? 'nexoedu-web').trim();
  if (!jwtIssuer || !jwtAudience) {
    throw new Error('JWT_ISSUER y JWT_AUDIENCE no pueden estar vacíos');
  }
  if (env.COOKIE_SECURE !== undefined && !['true', 'false'].includes(env.COOKIE_SECURE)) {
    throw new Error('COOKIE_SECURE debe ser true o false');
  }
  if (env.NODE_ENV === 'production' && env.COOKIE_SECURE === 'false') {
    throw new Error('COOKIE_SECURE debe estar activo en producción');
  }

  return {
    jwtAccessSecret,
    jwtIssuer,
    jwtAudience,
    jwtAccessTtlSeconds: positiveInteger(env.JWT_ACCESS_TTL_SECONDS, 900, 'JWT_ACCESS_TTL_SECONDS'),
    refreshTokenTtlDays: positiveInteger(env.REFRESH_TOKEN_TTL_DAYS, 7, 'REFRESH_TOKEN_TTL_DAYS'),
    cookieSecure: env.COOKIE_SECURE !== 'false',
  };
}

/** Lee la conexión del seed y las credenciales opcionales del superadmin. Lanza si falta un valor del par. */
export function loadSeedConfig(env: NodeJS.ProcessEnv = process.env) {
  const url = env.DIRECT_URL;
  if (!url) throw new Error('Falta la variable de entorno DIRECT_URL');
  const email = env.SEED_SUPERADMIN_EMAIL?.trim();
  const password = env.SEED_SUPERADMIN_PASSWORD;
  if (Boolean(email) !== Boolean(password)) {
    throw new Error('SEED_SUPERADMIN_EMAIL y SEED_SUPERADMIN_PASSWORD deben configurarse juntos');
  }
  return { url, superadmin: email && password ? { email, password } : null };
}

/**
 * Configuración de las migraciones de los colegios (HU-08): la usan el runner
 * `db:migrate:tenants` y TenantMigrator dentro de la API (provisioning).
 *
 * Usa DIRECT_URL y no DATABASE_URL porque `prisma migrate` y el candado del
 * runner (`pg_advisory_lock`) necesitan una conexión de sesión que dure toda la
 * ejecución; el pooler de transacciones las corta entre consultas (ADR 0006).
 * @throws Error si falta DIRECT_URL.
 */
export function loadMigrationConfig(env: NodeJS.ProcessEnv = process.env): { directUrl: string } {
  const directUrl = env.DIRECT_URL;
  if (!directUrl) throw new Error('Falta la variable de entorno DIRECT_URL');
  return { directUrl };
}

/** Configuración de los clientes Prisma de cada colegio (HU-19). */
export interface TenantDbConfig {
  /** Pooler de transacciones (6543 en Supabase). Nunca DIRECT_URL: ese pooler solo admite 15 conexiones. */
  databaseUrl: string;
  /** Conexiones del pool de cada cliente de colegio. */
  poolMax: number;
  /** Cuántos clientes de colegio se guardan a la vez antes de cerrar el menos usado. */
  clientCacheSize: number;
}

/**
 * Lee la configuración de TenantPrismaFactory. Va aparte de loadConfig, igual
 * que la de throttling, para que la factory no dependa del resto de la config.
 * @throws Error si falta DATABASE_URL o algún número no es un entero mayor que cero.
 */
export function loadTenantDbConfig(env: NodeJS.ProcessEnv = process.env): TenantDbConfig {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error('Falta la variable de entorno DATABASE_URL');
  return {
    databaseUrl,
    poolMax: readInteger(env, 'TENANT_DB_POOL_MAX', 2, 1),
    clientCacheSize: readInteger(env, 'TENANT_CLIENT_CACHE_SIZE', 20, 1),
  };
}

/** Configuración del correo y de los enlaces que van en él (HU-22). */
export interface MailConfig {
  /** Adaptador de correo. En S1 solo `console`; smtp y brevo llegan en S2 (HU-49). */
  provider: 'console';
  /** URL del front sin `/` final, para armar enlaces como `/activate/<token>`. */
  webBaseUrl: string;
  /** En producción el adaptador `console` oculta el correo del destinatario. */
  maskRecipients: boolean;
}

/**
 * Lee MAIL_PROVIDER y WEB_BASE_URL. Fuera de producción WEB_BASE_URL tiene un
 * valor por defecto (el front local); en producción es obligatoria, porque un
 * enlace roto en una invitación deja al colegio sin poder entrar.
 * @throws Error si el proveedor no existe todavía o la URL no es http(s).
 */
export function loadMailConfig(env: NodeJS.ProcessEnv = process.env): MailConfig {
  const provider = (env.MAIL_PROVIDER ?? 'console').trim();
  if (provider !== 'console') {
    throw new Error(`MAIL_PROVIDER "${provider}" no existe todavía: por ahora solo "console"`);
  }

  const isProduction = env.NODE_ENV === 'production';
  const rawUrl = env.WEB_BASE_URL?.trim() || (isProduction ? '' : 'http://localhost:3000');
  if (!rawUrl) throw new Error('Falta la variable de entorno WEB_BASE_URL');
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error(`WEB_BASE_URL no es una URL válida: "${rawUrl}"`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('WEB_BASE_URL debe empezar por http:// o https://');
  }

  return {
    provider,
    webBaseUrl: rawUrl.replace(/\/+$/, ''),
    maskRecipients: isProduction,
  };
}

/** Lee la URL opcional de Redis. Una cadena vacía deja deshabilitadas las colas. */
export function loadRedisUrl(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return env.REDIS_URL?.trim() || undefined;
}
