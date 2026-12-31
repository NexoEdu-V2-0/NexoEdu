import type { CreateTenantAdminRequest, CreateTenantRequest } from '@nexoedu/shared';
import { z } from 'zod';
import type { SchoolContactValues } from '@/features/school/types';
import type { SchoolFormValues } from './tenants.rules';

const WEBSITE = z.url({ protocol: /^https?$/, hostname: z.regexes.domain }).max(200);

/** Dato de contacto que puede quedar vacío; si se escribe algo, tiene que ser válido. */
function optionalText(isValid: (value: string) => boolean, message: string) {
  return z
    .string()
    .trim()
    .refine((value) => value === '' || isValid(value), message);
}

/** Mismas reglas de la API para el nombre del rector; se puede dejar vacío. */
function optionalPrincipalName() {
  return optionalText(
    (value) => value.length >= 3 && value.length <= 150 && /^(?=.*\p{L})[\p{L} '’-]+$/u.test(value),
    'Escribe entre 3 y 150 caracteres: letras, espacios, apóstrofos y guiones.',
  );
}

/**
 * Validación del formulario de alta de colegio. Se tipa con el contrato
 * compartido: si `CreateTenantRequest` cambia, esto deja de compilar.
 *
 * La API vuelve a validar todo; esto es para avisarle a la persona antes de enviar.
 * El segundo parámetro dice que la entrada del formulario tiene la misma forma;
 * sin él, zodResolver no sabe qué campos tiene el formulario.
 */
export const createTenantSchema: z.ZodType<CreateTenantRequest, CreateTenantRequest> = z.object({
  name: z.string().trim().min(1, 'Escribe el nombre de la institución.'),
  daneCode: z
    .string()
    .trim()
    .regex(/^\d{12}$/, 'El código DANE debe tener exactamente 12 dígitos.'),
  // El select entrega el id como número; si no eligieron barrio llega vacío.
  neighborhoodId: z.number({ message: 'Elige el barrio de la institución.' }).int().positive({
    message: 'Elige el barrio de la institución.',
  }),
  // Opcional: vacío significa que todavía no lo conocen.
  principalName: optionalPrincipalName().optional(),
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

const CONTACT_SHAPE = {
  principalName: optionalPrincipalName(),
  address: optionalText(
    (value) => value.length >= 3 && value.length <= 200,
    'Escribe entre 3 y 200 caracteres.',
  ),
  phone: optionalText(
    (value) => /^[0-9 ()+-]{7,20}$/.test(value),
    'Escribe entre 7 y 20 caracteres: números, espacios, +, - o paréntesis.',
  ),
  email: optionalText(
    (value) => z.email().max(254).safeParse(value).success,
    'Escribe un correo válido.',
  ).toLowerCase(),
  website: optionalText(
    (value) => WEBSITE.safeParse(value).success,
    'Escribe la dirección completa, empezando por https://',
  ),
};

/**
 * Contacto del colegio, para "Mi institución" (lo edita el admin). Tiene los mismos
 * límites que la edición del superadmin.
 */
export const schoolContactSchema: z.ZodType<SchoolContactValues, SchoolContactValues> =
  z.object(CONTACT_SHAPE);

/**
 * Validación de "Editar datos del colegio" (HU-25F). Repite los límites de
 * `PATCH /tenants/:id` para avisar antes de enviar.
 */
export const schoolFormSchema: z.ZodType<SchoolFormValues, SchoolFormValues> = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Escribe entre 3 y 150 caracteres.')
    .max(150, 'Escribe entre 3 y 150 caracteres.'),
  neighborhoodId: z.number({ message: 'Elige el barrio de la institución.' }).int().positive({
    message: 'Elige el barrio de la institución.',
  }),
  ...CONTACT_SHAPE,
});
