import type { CreateTenantAdminRequest, CreateTenantRequest } from '@nexoedu/shared';
import { z } from 'zod';

/**
 * Validación del formulario de alta de colegio. Se tipa con el contrato
 * compartido: si `CreateTenantRequest` cambia, esto deja de compilar.
 *
 * La API vuelve a validar todo; esto es para avisarle a la persona antes de enviar.
 * El segundo parámetro dice que la entrada del formulario tiene la misma forma;
 * sin él, zodResolver no sabe qué campos tiene el formulario.
 */
export const createTenantSchema: z.ZodType<CreateTenantRequest, CreateTenantRequest> = z.object({
  name: z.string().trim().min(1, 'Escribe el nombre del colegio.'),
  daneCode: z
    .string()
    .trim()
    .regex(/^\d{12}$/, 'El código DANE debe tener exactamente 12 dígitos.'),
  // El select entrega el id como número; si no eligieron barrio llega vacío.
  neighborhoodId: z.number({ message: 'Elige el barrio del colegio.' }).int().positive({
    message: 'Elige el barrio del colegio.',
  }),
  // Normalizamos antes de validar porque en public.users el correo se guarda
  // en minúsculas y sin espacios; así el admin no queda con dos cuentas.
  adminEmail: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email('Escribe un correo válido para el administrador.')),
});

/**
 * Validación del alta de un administrador de colegio (HU-24F). Normaliza el
 * correo igual que `adminEmail` del alta de colegio.
 */
export const createTenantAdminSchema: z.ZodType<
  CreateTenantAdminRequest,
  CreateTenantAdminRequest
> = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Escribe un correo válido.')),
});
