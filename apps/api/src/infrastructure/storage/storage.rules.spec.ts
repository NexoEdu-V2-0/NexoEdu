import { describe, expect, it } from 'vitest';
import {
  buildCampaignImageKey,
  buildSignedPath,
  isValidStorageKey,
  signStorageKey,
  verifyStorageSignature,
} from './storage.rules';

const SECRET = 'un-secreto-de-prueba-con-mas-de-32-caracteres';
const KEY = 'campaigns/district/3f2b8a4e-1c5d-4e6f-8a9b-0c1d2e3f4a5b.webp';
const NOW = Date.UTC(2026, 11, 30, 12, 0, 0);

describe('Claves de almacenamiento', () => {
  it('la clave que generamos es válida, para un colegio y para el distrito', () => {
    expect(isValidStorageKey(buildCampaignImageKey('district'))).toBe(true);
    expect(isValidStorageKey(buildCampaignImageKey('0b5e9d1a-7c2f-4a3b-9d8e-1f2a3b4c5d6e'))).toBe(
      true,
    );
  });

  it.each([
    '../secreto.webp',
    '/etc/passwd',
    'campaigns/../../x/3f2b8a4e-1c5d-4e6f-8a9b-0c1d2e3f4a5b.webp',
    'campaigns/district/foto.webp',
    'campaigns/district/3f2b8a4e-1c5d-4e6f-8a9b-0c1d2e3f4a5b.png',
    'campaigns/district/3f2b8a4e-1c5d-4e6f-8a9b-0c1d2e3f4a5b.webp/extra',
    '',
  ])('rechaza la clave "%s"', (key) => {
    expect(isValidStorageKey(key)).toBe(false);
  });
});

describe('Enlaces firmados', () => {
  const exp = Math.floor(NOW / 1000) + 3600;

  it('arma el enlace con vencimiento y firma', () => {
    const path = buildSignedPath(KEY, SECRET, 60, NOW);
    expect(path).toBe(`/api/files/${KEY}?exp=${exp}&sig=${signStorageKey(KEY, exp, SECRET)}`);
  });

  it('acepta una firma válida antes de vencer', () => {
    const sig = signStorageKey(KEY, exp, SECRET);
    expect(verifyStorageSignature(KEY, exp, sig, SECRET, NOW)).toBe(true);
  });

  it('rechaza un enlace vencido', () => {
    const sig = signStorageKey(KEY, exp, SECRET);
    expect(verifyStorageSignature(KEY, exp, sig, SECRET, (exp + 1) * 1000)).toBe(false);
  });

  it('rechaza una firma alterada, de otra clave, de otro vencimiento o con otro secreto', () => {
    const sig = signStorageKey(KEY, exp, SECRET);
    const other = 'campaigns/district/aaaaaaaa-1c5d-4e6f-8a9b-0c1d2e3f4a5b.webp';
    expect(verifyStorageSignature(KEY, exp, `${sig.slice(0, -1)}0`, SECRET, NOW)).toBe(false);
    expect(verifyStorageSignature(other, exp, sig, SECRET, NOW)).toBe(false);
    expect(verifyStorageSignature(KEY, exp + 60, sig, SECRET, NOW)).toBe(false);
    expect(verifyStorageSignature(KEY, exp, sig, `${SECRET}x`, NOW)).toBe(false);
  });

  it('rechaza firmas vacías, cortas o que no son hexadecimales', () => {
    expect(verifyStorageSignature(KEY, exp, '', SECRET, NOW)).toBe(false);
    expect(verifyStorageSignature(KEY, exp, 'abcd', SECRET, NOW)).toBe(false);
    expect(verifyStorageSignature(KEY, exp, 'zz'.repeat(32), SECRET, NOW)).toBe(false);
    expect(verifyStorageSignature(KEY, Number.NaN, 'ab', SECRET, NOW)).toBe(false);
  });
});
