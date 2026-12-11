import { createParamDecorator } from '@nestjs/common';
import { RequestContext, type RequestContextData } from '../context/request-context';

/** Identidad que el guard de autenticación guarda en la petición. */
export type AuthenticatedUser = NonNullable<RequestContextData['user']>;

/** Obtiene el usuario de la petición. Lanza si la ruta no tiene una sesión autenticada. */
export const CurrentUser = createParamDecorator((): AuthenticatedUser =>
  RequestContext.getUserOrThrow(),
);
