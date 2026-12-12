import { SetMetadata } from '@nestjs/common';

/** Clave de las rutas que requieren un colegio activo en el contexto. */
export const TENANT_SCOPED_KEY = 'nexoedu:tenant-scoped';

/** Marca un controlador o método que opera en el colegio del usuario. */
export function TenantScoped() {
  return SetMetadata(TENANT_SCOPED_KEY, true);
}
