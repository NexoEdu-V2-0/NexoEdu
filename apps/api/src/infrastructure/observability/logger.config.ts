/** Arma la configuración de pino y pino-http a partir de las variables de entorno. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import type { Params } from 'nestjs-pino';
import type { DestinationStream } from 'pino';
import type { Options } from 'pino-http';
import { RequestContext, type RequestContextData } from '../../common/context/request-context';
import type { LogConfig } from '../../config/env';
import {
  logContextFields,
  REDACT_PATHS,
  serializeRequest,
  serializeResponse,
} from './logger.rules';

/**
 * Busca pino-pretty. Es una dependencia de desarrollo: la imagen de Docker no la
 * trae, aunque docker-compose.yml la arranque con NODE_ENV=development.
 * @returns su ruta, o `undefined` si no está instalada (el log sale en JSON).
 */
function findPrettyTransport(): string | undefined {
  try {
    return require.resolve('pino-pretty');
  } catch {
    return undefined;
  }
}

/**
 * Configuración del logger de la API.
 * @param config nivel y formato ya validados.
 * @param destination a dónde escribir; sin él, la salida estándar. Lo usan las pruebas.
 * @returns los parámetros que recibe `LoggerModule` de nestjs-pino.
 */
export function buildLoggerParams(config: LogConfig, destination?: DestinationStream): Params {
  // El contexto de cada petición, guardado al empezar. La línea "request completed"
  // se escribe cuando la respuesta ya salió y ahí no hay garantía de tenerlo a mano.
  // Guardamos el objeto, no una copia: los guards le agregan usuario y colegio después.
  const contexts = new WeakMap<IncomingMessage, RequestContextData>();
  const requestFields = (request: IncomingMessage) => logContextFields(contexts.get(request));
  const pretty = config.pretty && !destination ? findPrettyTransport() : undefined;

  const options: Options<IncomingMessage, ServerResponse> = {
    level: config.level,
    redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
    // Agrega correlationId, tenantId y userId a cada línea escrita durante una petición.
    mixin: () => ({ ...logContextFields(RequestContext.find()) }),
    genReqId: (request, response) => {
      const context = RequestContext.find();
      if (context) contexts.set(request, context);
      // El middleware del contexto ya eligió el id; se usa el mismo en todo lado.
      return (
        context?.correlationId ?? String(response.getHeader('x-correlation-id') ?? randomUUID())
      );
    },
    customSuccessObject: (request, _response, fields: object) => ({
      ...fields,
      ...requestFields(request),
    }),
    customErrorObject: (request, _response, _error, fields: object) => ({
      ...fields,
      ...requestFields(request),
    }),
    serializers: { req: serializeRequest, res: serializeResponse },
    // Render y Docker llaman a /health todo el tiempo: registrarlo solo es ruido.
    autoLogging: { ignore: (request) => /^\/health([/?]|$)/.test(originalUrl(request)) },
    ...(pretty ? { transport: { target: pretty, options: { singleLine: true } } } : {}),
  };

  return { pinoHttp: destination ? [options, destination] : options };
}

/** Express recorta `url` dentro de un middleware; `originalUrl` conserva la ruta completa. */
function originalUrl(request: IncomingMessage & { originalUrl?: string }): string {
  return request.originalUrl ?? request.url ?? '';
}
