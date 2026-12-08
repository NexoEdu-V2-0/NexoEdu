/**
 * Lectura y validación de variables de entorno de la API.
 *
 * Toda la configuración que cambia entre entornos (local, Render, Alcaldía)
 * entra por aquí. Si falta algo obligatorio, la API no arranca y lo dice claro.
 */

/** Configuración ya validada que usa el resto de la aplicación. */
export interface AppConfig {
  /** Puerto HTTP donde escucha la API. */
  port: number;
  /** URL de PostgreSQL que usa la API en ejecución. */
  databaseUrl: string;
  /** Orígenes permitidos por CORS (pueden incluir `*` como comodín). */
  corsOrigins: string[];
  /** Si se publica la documentación Swagger en /docs. */
  swaggerEnabled: boolean;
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
  const swaggerEnabled =
    env.SWAGGER_ENABLED !== undefined
      ? env.SWAGGER_ENABLED === 'true'
      : env.NODE_ENV !== 'production';

  return { port, databaseUrl, corsOrigins, swaggerEnabled };
}

/**
 * Indica si un origen está permitido por la lista de CORS.
 * Un `*` en la lista equivale a "cualquier texto", por ejemplo
 * `https://nexoedu-*.vercel.app` acepta todos los previews de Vercel.
 */
export function isOriginAllowed(origin: string, allowed: string[]): boolean {
  return allowed.some((pattern) => {
    // Escapamos los caracteres especiales de regex y convertimos `*` en `.*`.
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    return new RegExp(`^${escaped}$`).test(origin);
  });
}
