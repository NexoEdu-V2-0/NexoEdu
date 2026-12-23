import type { ForgotPasswordRequest } from '@nexoedu/shared';
import { z } from 'zod';
import { PASSWORD_MIN_LENGTH } from '@/lib/auth/password.rules';

const newPassword = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `La contraseña debe tener mínimo ${PASSWORD_MIN_LENGTH} caracteres.`);
const confirmPassword = z.string().min(1, 'Escribe otra vez la contraseña.');

/** Lo que tienen en común los formularios que crean una contraseña. */
interface PasswordPair {
  password: string;
  confirmPassword: string;
}

function passwordsMatch(values: PasswordPair): boolean {
  return values.password === values.confirmPassword;
}

const mismatch = { message: 'Las contraseñas no coinciden.', path: ['confirmPassword'] };

/** Valores de los formularios de activar la cuenta y de restablecer la contraseña. */
export type NewPasswordFormValues = PasswordPair;

/**
 * Validación para crear una contraseña desde un enlace del correo (activar o
 * restablecer). El token no va aquí: sale de la URL y se agrega al enviar.
 */
export const newPasswordSchema: z.ZodType<NewPasswordFormValues, NewPasswordFormValues> = z
  .object({ password: newPassword, confirmPassword })
  .refine(passwordsMatch, mismatch);

/** Valores de la sección "Cambiar contraseña". */
export interface ChangePasswordFormValues extends PasswordPair {
  currentPassword: string;
}

/** Validación de "Cambiar contraseña". Si la actual es correcta solo lo sabe la API. */
export const changePasswordSchema: z.ZodType<ChangePasswordFormValues, ChangePasswordFormValues> = z
  .object({
    currentPassword: z.string().min(1, 'Escribe tu contraseña actual.'),
    password: newPassword,
    confirmPassword,
  })
  .refine(passwordsMatch, mismatch);

/** Validación de "Recupera tu contraseña", tipada con el contrato. */
export const forgotPasswordSchema: z.ZodType<ForgotPasswordRequest, ForgotPasswordRequest> =
  z.object({
    // En public.users el correo está en minúsculas y sin espacios.
    email: z.string().trim().toLowerCase().pipe(z.email('Escribe un correo válido.')),
  });
