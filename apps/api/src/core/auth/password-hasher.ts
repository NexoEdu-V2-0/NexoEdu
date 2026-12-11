import { Injectable } from '@nestjs/common';
import { argon2id, hash, verify } from 'argon2';

// Este hash fijo usa los parámetros por defecto de Argon2id. Los correos
// desconocidos también pasan por verify y siempre se rechazan en el servicio.
const dummyHash =
  '$argon2id$v=19$m=65536,t=3,p=4$dGVzdC1zYWx0LWZvci1uZXhv$NNeyyYgFCLaB9B4cvKWN/5asweDzu+TLpCAsoeyg8pQ';

/** Genera y verifica hashes de contraseña con Argon2id. */
@Injectable()
export class PasswordHasher {
  /** Devuelve el hash de una contraseña. Propaga fallos de Argon2. */
  hash(password: string): Promise<string> {
    return hash(password, { type: argon2id });
  }

  /** Verifica la contraseña, incluso cuando la cuenta todavía no tiene hash. */
  async verify(password: string, passwordHash?: string | null): Promise<boolean> {
    const matches = await verify(passwordHash ?? dummyHash, password);
    return Boolean(passwordHash) && matches;
  }
}
