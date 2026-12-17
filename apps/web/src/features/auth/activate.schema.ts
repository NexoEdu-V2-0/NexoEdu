import { z } from 'zod';
import { PASSWORD_MIN_LENGTH } from '@/lib/auth/password.rules';

/** Valores del formulario de activación. */
export interface ActivateFormValues {
  password: string;
  confirmPassword: string;
}

/**
 * Validación del formulario de activación (vista ActErrores del diseño).
 * El token no va aquí: sale de la URL y se agrega al enviar.
 */
export const activateSchema: z.ZodType<ActivateFormValues, ActivateFormValues> = z
  .object({
    password: z
      .string()
      .min(
        PASSWORD_MIN_LENGTH,
        `La contraseña debe tener mínimo ${PASSWORD_MIN_LENGTH} caracteres.`,
      ),
    confirmPassword: z.string().min(1, 'Escribe otra vez la contraseña.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Las contraseñas no coinciden.',
    path: ['confirmPassword'],
  });
