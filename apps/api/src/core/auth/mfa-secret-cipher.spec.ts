import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret } from './mfa-secret-cipher';

const key = randomBytes(32);
const secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

describe('cifrado del secreto de MFA', () => {
  it('recupera el secreto y no lo deja legible ni repetido', () => {
    const first = encryptSecret(secret, key);
    expect(first).toMatch(/^v1:/);
    expect(first).not.toContain(secret);
    expect(encryptSecret(secret, key)).not.toBe(first);
    expect(decryptSecret(first, key)).toBe(secret);
  });

  it('falla si alteran el valor, recortan la etiqueta o cambian el formato', () => {
    const [version, iv, tag, data] = encryptSecret(secret, key).split(':') as string[];
    const bytes = Buffer.from(data!, 'base64');
    bytes[0] = bytes[0]! ^ 1;
    const short = Buffer.from(tag!, 'base64').subarray(0, 4).toString('base64');
    for (const value of [
      [version, iv, tag, bytes.toString('base64')].join(':'),
      [version, iv, short, data].join(':'),
      'v2:a:b:c',
      secret,
    ]) {
      expect(() => decryptSecret(value, key)).toThrow();
    }
  });

  it('falla con otra llave', () => {
    expect(() => decryptSecret(encryptSecret(secret, key), randomBytes(32))).toThrow();
  });
});
