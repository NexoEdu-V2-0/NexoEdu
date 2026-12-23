import type { MfaSetupRequest, MfaVerifyRequest } from '@nexoedu/shared';
import { z } from 'zod';

/** Validación de la contraseña antes de mostrar el QR. */
export const mfaSetupSchema: z.ZodType<MfaSetupRequest, MfaSetupRequest> = z.object({
  currentPassword: z.string().min(1, 'Escribe tu contraseña actual.'),
});

/** Validación del código, la misma en el login y al activar. */
export const mfaCodeSchema: z.ZodType<MfaVerifyRequest, MfaVerifyRequest> = z.object({
  code: z.string().regex(/^\d{6}$/, 'Escribe los 6 dígitos del código.'),
});

/**
 * Saca los datos del QR para quien no puede escanearlo. La clave va en grupos de
 * cuatro para copiarla a mano sin perderse.
 *
 * @param otpauthUrl Dirección `otpauth://` que entregó la API.
 * @returns Por ejemplo `{ account: 'ana@demo.test', key: 'JBSW Y3DP EHPK 3PXP' }`.
 */
export function setupDataFrom(otpauthUrl: string): { account: string; key: string } {
  const url = new URL(otpauthUrl);
  // La ruta es "//totp/Emisor:cuenta", con la cuenta codificada.
  const label = decodeURIComponent(url.pathname.split('/').at(-1) ?? '');
  const secret = url.searchParams.get('secret') ?? '';
  return {
    account: label.slice(label.indexOf(':') + 1),
    key: secret.replace(/(.{4})(?=.)/g, '$1 '),
  };
}
