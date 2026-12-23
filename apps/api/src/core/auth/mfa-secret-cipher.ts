import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * Cifra el secreto TOTP con AES-256-GCM antes de guardarlo: quien robe la base no
 * puede generar códigos sin la llave, que solo está en el entorno de la API.
 * @param secret secreto en base32.
 * @param key llave de 32 bytes.
 * @returns `v1:<iv>:<tag>:<cifrado>` en base64. El `v1` permite cambiar el formato luego.
 */
export function encryptSecret(secret: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const parts = [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64'));
  return ['v1', ...parts].join(':');
}

/**
 * Descifra lo que guardó {@link encryptSecret}.
 * @throws Error si el formato no es el esperado, el valor fue alterado o la llave es otra.
 */
export function decryptSecret(value: string, key: Buffer): string {
  const [version, iv, tag, encrypted] = value.split(':');
  if (version !== 'v1' || !iv || !tag || !encrypted) {
    throw new Error('El secreto de MFA guardado no tiene un formato válido');
  }
  // authTagLength fija el tamaño: si no, GCM aceptaría una etiqueta recortada.
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'), {
    authTagLength: 16,
  });
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}
