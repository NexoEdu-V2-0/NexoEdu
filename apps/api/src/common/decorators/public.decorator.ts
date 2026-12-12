import { SetMetadata } from '@nestjs/common';

/** Clave de los controladores y rutas que admiten peticiones sin sesión. */
export const PUBLIC_KEY = 'nexoedu:public';

/** Marca un controlador o método como público. */
export function Public() {
  return SetMetadata(PUBLIC_KEY, true);
}
