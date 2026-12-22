import { BadRequestException } from '@nestjs/common';
import { ErrorCode } from '@nexoedu/shared';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const contents = readFileSync(join(__dirname, '../../assets/common-passwords.txt'), 'utf8');
const separator = '\n---\n';
const start = contents.indexOf(separator);
if (start < 0) throw new Error('No se pudo cargar la lista de contraseñas comunes.');
const entries = contents
  .slice(start + separator.length)
  .split(/\r?\n/)
  .filter(Boolean);
if (entries.length !== 10_000) throw new Error('La lista de contraseñas comunes está incompleta.');
const commonPasswords = new Set(entries.map((value) => value.toLowerCase()));

/**
 * Revisa la política sin depender de HTTP, para usarla también fuera de Nest (seed demo).
 * @returns el mensaje del problema, o null si la contraseña cumple.
 */
export function findPasswordPolicyError(password: string): string | null {
  if ([...password].length < 10) return 'La contraseña debe tener al menos 10 caracteres.';
  if (commonPasswords.has(password.toLowerCase())) {
    return 'Elige una contraseña que no sea de uso común.';
  }
  return null;
}

/** Rechaza contraseñas cortas o comunes; conserva el texto original para el hash. */
export function assertPasswordPolicy(password: string, field: 'password' | 'newPassword'): void {
  const message = findPasswordPolicyError(password);
  if (message) invalidPassword(field, message);
}

/** Devuelve un 400 de validación asociado al campo de contraseña indicado. */
export function invalidPassword(field: string, message: string): never {
  throw new BadRequestException({
    code: ErrorCode.VALIDATION_FAILED,
    message,
    details: [{ field, message }],
  });
}
