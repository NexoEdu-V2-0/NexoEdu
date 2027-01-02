/**
 * Lectura y validación de variables de entorno de la API.
 *
 * Toda la configuración que cambia entre entornos (local, Render, Alcaldía)
 * entra por aquí. Si falta algo obligatorio, la API no arranca y lo dice claro.
 */
import { validateCronExpression } from 'cron';

/**
 * Trozos que delatan un valor copiado de un `.env.example` o de docker-compose.yml:
 * los secretos de ejemplo, los `CHANGE_ME` por llenar y la clave local de Postgres.
 */
const EXAMPLE_VALUE_MARKERS = ['change-before-deploy', 'change_me', ':nexoedu@'];

/**
 * En producción, rechaza una variable que todavía tenga un valor de ejemplo (HU-75).
 * El mensaje solo lleva el nombre de la variable: su valor puede ser un secreto y
 * este error termina en el log.
 * @throws Error si `NODE_ENV=production` y el valor es de ejemplo.
 */
function rejectExampleValue(env: NodeJS.ProcessEnv, name: string): void {
  if (env.NODE_ENV !== 'production') return;
  const value = env[name]?.toLowerCase() ?? '';
  if (EXAMPLE_VALUE_MARKERS.some((marker) => value.includes(marker))) {
    throw new Error(`${name} tiene un valor de ejemplo: genera uno propio para producción`);
  }
}

/** Configuración de JWT y de la cookie de renovación. */
export interface AuthConfig {
  jwtAccessSecret: string;
  jwtIssuer: string;
  jwtAudience: string;
  jwtAccessTtlSeconds: number;
  refreshTokenTtlDays: number;
  cookieSecure: boolean;
}

/** Configuración del MFA del superadmin (HU-17). */
export interface MfaConfig {
  /** Nombre que muestra la app de autenticación junto a la cuenta. */
  issuer: string;
  /** Llave AES-256 (32 bytes) con la que se cifran los secretos TOTP en la base. */
  encryptionKey: Buffer;
}

/** Niveles de log que entiende pino; `silent` apaga todo. */
const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

/** Configuración de los logs de la API (HU-67). */
export interface LogConfig {
  /** Nivel mínimo que se escribe. */
  level: (typeof LOG_LEVELS)[number];
  /** Fuera de producción el log sale legible; en producción, una línea JSON por evento. */
  pretty: boolean;
}

/**
 * Lee LOG_LEVEL (por defecto `info`). Va aparte de loadConfig porque el módulo de
 * logs no necesita (ni debe exigir) el resto de la configuración.
 * @throws Error si el nivel no existe.
 */
export function loadLogConfig(env: NodeJS.ProcessEnv = process.env): LogConfig {
  const raw = env.LOG_LEVEL?.trim() || 'info';
  const level = LOG_LEVELS.find((name) => name === raw);
  if (!level) {
    throw new Error(`LOG_LEVEL "${raw}" no existe: usa ${LOG_LEVELS.join(', ')}`);
  }
  return { level, pretty: env.NODE_ENV !== 'production' };
}

/** Configuración ya validada que usa el resto de la aplicación. */
export interface AppConfig {
  /** Puerto HTTP donde escucha la API. */
  port: number;
  auth: AuthConfig;
  mfa: MfaConfig;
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
  /**
   * Clave que comparten la API y el proxy que pasa la IP real del usuario
   * (Vercel en las pruebas). Con `null` solo cuenta `trustProxy`.
   */
  proxySecret: string | null;
  /** Límites de peticiones por minuto (HU-12). */
  throttle: ThrottleConfig;
  /** Límites de la carga masiva de estudiantes (HU-37). */
  imports: ImportsConfig;
  /** Nivel y formato de los logs (HU-67). */
  log: LogConfig;
  /**
   * Avisos sobre la configuración. main.ts los escribe cuando el logger ya está
   * listo, para que salgan con el mismo formato que el resto.
   */
  warnings: string[];
}

/** Límites de la carga masiva de estudiantes. */
export interface ImportsConfig {
  /** Filas de datos máximas por archivo. */
  maxRows: number;
  /** Tamaño máximo del archivo, en megabytes. */
  maxFileMb: number;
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
 * Lee solo los límites de la carga masiva. Va aparte de loadConfig por la misma
 * razón que el throttling: el controlador la consulta sin necesitar DATABASE_URL,
 * y el servicio la lee en cada carga.
 * @throws Error si algún límite no es un entero mayor que cero.
 */
export function loadImportsConfig(env: NodeJS.ProcessEnv = process.env): ImportsConfig {
  return {
    maxRows: readInteger(env, 'IMPORT_MAX_ROWS', 5000, 1),
    maxFileMb: readInteger(env, 'IMPORT_MAX_FILE_MB', 5, 1),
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
  rejectExampleValue(env, 'DATABASE_URL');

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

  const warnings: string[] = [];

  // Seguridad (OWASP A02): en producción Swagger nunca queda abierto a cualquiera.
  // Si está encendido pero sin usuario y contraseña, lo apagamos en vez de exponerlo.
  if (swaggerEnabled && !swaggerAuth && env.NODE_ENV === 'production') {
    warnings.push(
      'SWAGGER_ENABLED=true sin SWAGGER_USER y SWAGGER_PASSWORD: Swagger queda apagado en producción.',
    );
    swaggerEnabled = false;
  }

  // Por defecto confiamos en un proxy (Render, Vercel o Nginx). Con 0 la API
  // usaría la IP de la conexión directa, que es lo correcto sin proxy delante.
  const trustProxy = readInteger(env, 'TRUST_PROXY', 1, 0);

  // Opcional. Una clave corta se podría adivinar y dejaría inventar la IP.
  const proxySecret = env.PROXY_SHARED_SECRET?.trim() || null;
  if (proxySecret && proxySecret.length < 32) {
    throw new Error('PROXY_SHARED_SECRET debe tener al menos 32 caracteres');
  }

  return {
    port,
    databaseUrl,
    corsOrigins,
    swaggerEnabled,
    swaggerAuth,
    trustProxy,
    proxySecret,
    throttle: loadThrottleConfig(env),
    imports: loadImportsConfig(env),
    auth: loadAuthConfig(env),
    mfa: loadMfaConfig(env),
    log: loadLogConfig(env),
    warnings,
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
  rejectExampleValue(env, 'JWT_ACCESS_SECRET');
  const jwtAccessSecret = env.JWT_ACCESS_SECRET ?? '';
  if (jwtAccessSecret.trim().length < 32) {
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

// Solo para desarrollo y pruebas, para que todo arranque sin configurar nada.
const DEV_MFA_KEY = Buffer.from('nexoedu-local-mfa-key-32-bytes!!').toString('base64');

/**
 * Lee MFA_ISSUER y MFA_ENCRYPTION_KEY. Fuera de producción la llave es opcional;
 * en producción es obligatoria, porque con la llave de desarrollo (que está en el
 * repo) cifrar los secretos no protegería nada.
 * @throws Error si falta en producción, es de ejemplo o no son 32 bytes en base64.
 */
export function loadMfaConfig(env: NodeJS.ProcessEnv = process.env): MfaConfig {
  rejectExampleValue(env, 'MFA_ENCRYPTION_KEY');
  const issuer = (env.MFA_ISSUER ?? 'NexoEdu').trim();
  if (!issuer) throw new Error('MFA_ISSUER no puede estar vacío');

  const isProduction = env.NODE_ENV === 'production';
  const rawKey = env.MFA_ENCRYPTION_KEY?.trim() || (isProduction ? '' : DEV_MFA_KEY);
  // Buffer.from ignora los caracteres raros en silencio: por eso validamos el texto
  // (43 caracteres y un `=` son exactamente 32 bytes).
  if (!/^[A-Za-z0-9+/]{43}=$/.test(rawKey)) {
    throw new Error('MFA_ENCRYPTION_KEY debe ser 32 bytes en base64 (openssl rand -base64 32)');
  }
  return { issuer, encryptionKey: Buffer.from(rawKey, 'base64') };
}

/**
 * Lee la conexión del seed y las credenciales opcionales del superadmin.
 * @throws Error si falta un valor del par o, en producción, si alguno es de ejemplo.
 */
export function loadSeedConfig(env: NodeJS.ProcessEnv = process.env) {
  const url = env.DIRECT_URL;
  if (!url) throw new Error('Falta la variable de entorno DIRECT_URL');
  rejectExampleValue(env, 'DIRECT_URL');
  rejectExampleValue(env, 'SEED_SUPERADMIN_PASSWORD');
  const email = env.SEED_SUPERADMIN_EMAIL?.trim();
  const password = env.SEED_SUPERADMIN_PASSWORD;
  if (Boolean(email) !== Boolean(password)) {
    throw new Error('SEED_SUPERADMIN_EMAIL y SEED_SUPERADMIN_PASSWORD deben configurarse juntos');
  }
  return { url, superadmin: email && password ? { email, password } : null };
}

/**
 * Lee la configuración del seed de datos demo (HU-09). Usa DIRECT_URL, como el seed
 * de catálogos. La contraseña es opcional; su política la revisa el seed.
 * @throws Error si es producción sin `ALLOW_DEMO_SEED=true`, falta DIRECT_URL o, en
 * producción, alguna variable trae un valor de ejemplo.
 */
export function loadDemoSeedConfig(env: NodeJS.ProcessEnv = process.env) {
  // Va primero: en producción sin permiso no importa nada más.
  const allowInProduction = env.ALLOW_DEMO_SEED === 'true';
  if (env.NODE_ENV === 'production' && !allowInProduction) {
    throw new Error(
      'El seed de datos demo no corre en producción. Si de verdad quieres, usa ALLOW_DEMO_SEED=true.',
    );
  }
  const url = env.DIRECT_URL;
  if (!url) throw new Error('Falta la variable de entorno DIRECT_URL');
  rejectExampleValue(env, 'DIRECT_URL');
  rejectExampleValue(env, 'DEMO_SEED_PASSWORD');
  return { url, allowInProduction, password: env.DEMO_SEED_PASSWORD || null };
}

/**
 * Configuración de las migraciones de los colegios (HU-08): la usan el runner
 * `db:migrate:tenants` y TenantMigrator dentro de la API (provisioning).
 *
 * Usa DIRECT_URL y no DATABASE_URL porque `prisma migrate` y el candado del
 * runner (`pg_advisory_lock`) necesitan una conexión de sesión que dure toda la
 * ejecución; el pooler de transacciones las corta entre consultas (ADR 0006).
 * @throws Error si falta DIRECT_URL o, en producción, si es la de ejemplo.
 */
export function loadMigrationConfig(env: NodeJS.ProcessEnv = process.env): { directUrl: string } {
  const directUrl = env.DIRECT_URL;
  if (!directUrl) throw new Error('Falta la variable de entorno DIRECT_URL');
  rejectExampleValue(env, 'DIRECT_URL');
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
  rejectExampleValue(env, 'DATABASE_URL');
  return {
    databaseUrl,
    poolMax: readInteger(env, 'TENANT_DB_POOL_MAX', 2, 1),
    clientCacheSize: readInteger(env, 'TENANT_CLIENT_CACHE_SIZE', 20, 1),
  };
}

/** Configuración del correo y de los enlaces que van en él (HU-22, HU-49). */
export interface MailConfig {
  /** Adaptador de correo: `console` (solo log), `smtp` (Mailpit) o `brevo` (API HTTP). */
  provider: 'console' | 'smtp' | 'brevo';
  /** Remitente: `NexoEdu <no-reply@…>` o solo el correo. */
  from: string;
  /** Servidor SMTP (solo lo usa el adaptador `smtp`). */
  smtp: { host: string; port: number };
  /** API key de Brevo. Solo viene con `MAIL_PROVIDER=brevo`; es un secreto. */
  brevoApiKey: string | undefined;
  /** Máximo de correos por día (hora de Bogotá); el resto se manda al día siguiente. */
  dailyLimit: number;
  /** URL del front sin `/` final, para armar enlaces como `/activate/<token>`. */
  webBaseUrl: string;
  /** En producción el adaptador `console` solo escribe el nombre de la plantilla. */
  hideConsoleContent: boolean;
}

const MAIL_PROVIDERS: readonly MailConfig['provider'][] = ['console', 'smtp', 'brevo'];
const DEFAULT_MAIL_FROM = 'NexoEdu <no-reply@nexoedu.local>';

/**
 * Lee las variables MAIL_*, SMTP_*, BREVO_API_KEY y WEB_BASE_URL. MAIL_FROM tiene valor por defecto y WEB_BASE_URL también fuera de
 * producción; en producción WEB_BASE_URL es obligatoria (un enlace roto en una invitación deja al colegio
 * sin poder entrar). Con Brevo, MAIL_FROM y BREVO_API_KEY son obligatorias: el
 * remitente tiene que ser uno verificado en Brevo.
 * @throws Error si el proveedor no existe, falta algo obligatorio o la URL no es http(s).
 */
export function loadMailConfig(env: NodeJS.ProcessEnv = process.env): MailConfig {
  const rawProvider = (env.MAIL_PROVIDER ?? 'console').trim();
  const provider = MAIL_PROVIDERS.find((name) => name === rawProvider);
  if (!provider) {
    throw new Error(`MAIL_PROVIDER "${rawProvider}" no existe: usa "console", "smtp" o "brevo"`);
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

  const configuredFrom = env.MAIL_FROM?.trim();
  const brevoApiKey = env.BREVO_API_KEY?.trim() || undefined;
  if (provider === 'brevo') {
    if (!configuredFrom)
      throw new Error('Falta la variable de entorno MAIL_FROM (MAIL_PROVIDER=brevo)');
    if (!brevoApiKey)
      throw new Error('Falta la variable de entorno BREVO_API_KEY (MAIL_PROVIDER=brevo)');
    rejectExampleValue(env, 'BREVO_API_KEY');
  }

  return {
    provider,
    from: configuredFrom || DEFAULT_MAIL_FROM,
    smtp: {
      host: env.SMTP_HOST?.trim() || 'localhost',
      port: readInteger(env, 'SMTP_PORT', 1025, 1),
    },
    brevoApiKey,
    dailyLimit: readInteger(env, 'MAIL_DAILY_LIMIT', 300, 1),
    webBaseUrl: rawUrl.replace(/\/+$/, ''),
    hideConsoleContent: isProduction,
  };
}

/**
 * Lee REMINDERS_CRON (HU-51). Sin valor no se programa nada: en pruebas los
 * recordatorios se corren a mano porque Render Free se duerme.
 */
export function loadRemindersConfig(env: NodeJS.ProcessEnv = process.env): {
  cron: string | undefined;
} {
  return { cron: env.REMINDERS_CRON?.trim() || undefined };
}

/**
 * Lee DOCUMENT_PURGE_CRON (HU-114). Sin valor no se programa nada: en pruebas el
 * borrado de documentos viejos se corre a mano con `documents:purge`.
 */
export function loadDocumentPurgeConfig(env: NodeJS.ProcessEnv = process.env): {
  cron: string | undefined;
} {
  return { cron: env.DOCUMENT_PURGE_CRON?.trim() || undefined };
}

/** Configuración de las alertas de seguridad (HU-74). */
export interface AlertsConfig {
  /** Correo del equipo que recibe las alertas. Sin él, las alertas quedan apagadas. */
  emailTo: string | undefined;
  /** Ventana deslizante, en minutos, en la que se cuentan los eventos. */
  windowMinutes: number;
  /** Logins fallidos dentro de la ventana que disparan la alerta. */
  failedLoginThreshold: number;
  /** Accesos denegados entre colegios dentro de la ventana que disparan la alerta. */
  crossTenantThreshold: number;
  /** Errores 5xx dentro de la ventana que disparan la alerta. */
  serverErrorThreshold: number;
  /** Correos que agotaron sus reintentos dentro de la ventana que disparan la alerta. */
  mailFailedThreshold: number;
}

/**
 * Lee las variables ALERT_*. Todas son opcionales: sin `ALERT_EMAIL_TO` las alertas
 * quedan apagadas y los umbrales usan su valor por defecto.
 * @throws Error si un umbral o la ventana no es un entero mayor o igual a 1.
 */
export function loadAlertsConfig(env: NodeJS.ProcessEnv = process.env): AlertsConfig {
  return {
    emailTo: env.ALERT_EMAIL_TO?.replace(/\s+/g, '').toLowerCase() || undefined,
    windowMinutes: readInteger(env, 'ALERT_WINDOW_MINUTES', 10, 1),
    failedLoginThreshold: readInteger(env, 'ALERT_FAILED_LOGIN_THRESHOLD', 20, 1),
    crossTenantThreshold: readInteger(env, 'ALERT_CROSS_TENANT_THRESHOLD', 5, 1),
    serverErrorThreshold: readInteger(env, 'ALERT_SERVER_ERROR_THRESHOLD', 10, 1),
    mailFailedThreshold: readInteger(env, 'ALERT_MAIL_FAILED_THRESHOLD', 3, 1),
  };
}

/**
 * Lee el horario del cálculo diario de métricas (HU-53), en UTC. Sin la variable
 * corre a las 05:00, que es la medianoche de Bogotá.
 * @returns la expresión cron, o `null` si la variable está vacía (cron apagado).
 * @throws Error si no es una expresión cron válida.
 */
export function loadMetricsCron(env: NodeJS.ProcessEnv = process.env): string | null {
  const expression = (env.METRICS_CRON ?? '0 5 * * *').trim();
  if (!expression) return null;
  if (!validateCronExpression(expression).valid) {
    throw new Error(`METRICS_CRON no es una expresión cron válida: "${expression}"`);
  }
  return expression;
}

/**
 * Lee la URL opcional de Redis. Una cadena vacía deja deshabilitadas las colas.
 * @throws Error si en producción trae la contraseña de ejemplo. Es a propósito: arrancar
 * sin colas escondería que falta configurar Redis.
 */
export function loadRedisUrl(env: NodeJS.ProcessEnv = process.env): string | undefined {
  rejectExampleValue(env, 'REDIS_URL');
  return env.REDIS_URL?.trim() || undefined;
}

/** Conexión a un almacenamiento compatible con S3 (ADR 0016). */
export interface S3Config {
  endpoint: string;
  region: string;
  /** Bucket privado donde viven las imágenes. */
  bucket: string;
  accessKeyId: string;
  /** Es un secreto, igual que `accessKeyId`. */
  secretAccessKey: string;
}

/** Configuración del almacenamiento de archivos (HU-76, ADR 0012 y 0016). */
export interface StorageConfig {
  provider: 'local' | 's3';
  /** Carpeta donde guarda el adaptador `local` (en Docker, un volumen). */
  localDir: string;
  /** Secreto que firma los enlaces `/files/...` del adaptador `local`. */
  signingSecret: string;
  /** Solo viene con `s3`. */
  s3: S3Config | undefined;
  /** Minutos que dura una URL firmada. */
  signedUrlTtlMinutes: number;
}

const STORAGE_PROVIDERS: readonly StorageConfig['provider'][] = ['local', 's3'];
const EXAMPLE_STORAGE_SECRET = 'local-only-nexoedu-storage-secret-change-before-deploy';

/** Lee las variables S3_*; la dirección y las llaves son obligatorias. */
function readS3Config(env: NodeJS.ProcessEnv): S3Config {
  const required = (name: string): string => {
    const value = env[name]?.trim();
    if (!value) throw new Error(`Falta la variable de entorno ${name} (STORAGE_PROVIDER=s3)`);
    return value;
  };
  return {
    endpoint: required('S3_ENDPOINT'),
    region: env.S3_REGION?.trim() || 'us-east-1',
    bucket: env.S3_BUCKET?.trim() || 'campaign-images',
    accessKeyId: required('S3_ACCESS_KEY_ID'),
    secretAccessKey: required('S3_SECRET_ACCESS_KEY'),
  };
}

/**
 * Lee las variables STORAGE_* y S3_*. En producción `STORAGE_PROVIDER` es
 * obligatoria: Render borra el disco en cada despliegue y un `local` por olvido
 * perdería las imágenes sin avisar (ADR 0012).
 * @throws Error si el proveedor no existe o falta un dato obligatorio de ese proveedor.
 */
export function loadStorageConfig(env: NodeJS.ProcessEnv = process.env): StorageConfig {
  const isProduction = env.NODE_ENV === 'production';
  const rawProvider = env.STORAGE_PROVIDER?.trim() || (isProduction ? '' : 'local');
  if (!rawProvider) throw new Error('Falta la variable de entorno STORAGE_PROVIDER');
  const provider = STORAGE_PROVIDERS.find((name) => name === rawProvider);
  if (!provider) {
    throw new Error(`STORAGE_PROVIDER "${rawProvider}" no existe: usa "local" o "s3"`);
  }

  const s3 = provider === 's3' ? readS3Config(env) : undefined;

  // Fuera de producción dejamos un secreto de ejemplo para que `docker compose up` y las
  // pruebas funcionen sin configurar nada; en producción tiene que ser propio.
  const signingSecret =
    env.STORAGE_SIGNING_SECRET?.trim() || (isProduction ? '' : EXAMPLE_STORAGE_SECRET);
  if (provider === 'local') rejectExampleValue(env, 'STORAGE_SIGNING_SECRET');
  if (provider === 'local' && signingSecret.length < 32) {
    throw new Error(
      'STORAGE_SIGNING_SECRET debe tener al menos 32 caracteres (STORAGE_PROVIDER=local)',
    );
  }

  return {
    provider,
    localDir: env.STORAGE_LOCAL_DIR?.trim() || (isProduction ? '/data/uploads' : './.uploads'),
    signingSecret,
    s3,
    signedUrlTtlMinutes: readInteger(env, 'STORAGE_SIGNED_URL_TTL_MINUTES', 60, 1),
  };
}

/**
 * Lee el tamaño máximo de la imagen de una campaña, en megabytes. Va aparte porque el
 * decorador del controlador lo consulta al cargar el módulo.
 * @throws Error si no es un entero mayor que cero.
 */
export function loadCampaignImageMaxMb(env: NodeJS.ProcessEnv = process.env): number {
  return readInteger(env, 'CAMPAIGN_IMAGE_MAX_MB', 2, 1);
}
