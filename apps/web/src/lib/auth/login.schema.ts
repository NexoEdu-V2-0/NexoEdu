import type { LoginRequest } from '@nexoedu/shared';
import { z } from 'zod';

/**
 * Validación del formulario de login, tipada con el contrato `LoginRequest`.
 * Solo revisa que haya algo que enviar; si la clave es mala lo dice la API.
 */
export const loginSchema: z.ZodType<LoginRequest, LoginRequest> = z.object({
  // En public.users el correo está en minúsculas y sin espacios.
  email: z.string().trim().toLowerCase().pipe(z.email('Escribe un correo válido.')),
  password: z.string().min(1, 'Escribe tu contraseña.'),
});
