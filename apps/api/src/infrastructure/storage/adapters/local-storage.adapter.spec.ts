import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildCampaignImageKey } from '../storage.rules';
import { LocalStorageAdapter } from './local-storage.adapter';

const SECRET = 'un-secreto-de-prueba-con-mas-de-32-caracteres';
let dir: string;
let adapter: LocalStorageAdapter;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'nexoedu-storage-'));
  adapter = new LocalStorageAdapter(dir, SECRET, 60);
});

afterEach(() => rm(dir, { recursive: true, force: true }));

describe('LocalStorageAdapter', () => {
  it('guarda, lee y borra un archivo, creando las carpetas', async () => {
    const key = buildCampaignImageKey('district');
    await adapter.put(key, Buffer.from('hola'));
    expect((await readFile(path.join(dir, key))).toString()).toBe('hola');
    expect((await adapter.read(key))?.toString()).toBe('hola');

    await adapter.delete(key);
    expect(await adapter.read(key)).toBeNull();
  });

  it('borrar un archivo que no existe no falla', async () => {
    await expect(adapter.delete(buildCampaignImageKey('district'))).resolves.toBeUndefined();
  });

  it('devuelve un enlace /api/files firmado', async () => {
    const key = buildCampaignImageKey('district');
    expect(await adapter.getSignedUrl(key)).toMatch(
      new RegExp(`^/api/files/${key}\\?exp=\\d+&sig=[0-9a-f]{64}$`),
    );
  });

  it.each(['../fuera.webp', '/etc/passwd', 'campaigns/../../x.webp'])(
    'rechaza la clave "%s" y no escribe nada',
    async (key) => {
      await expect(adapter.put(key, Buffer.from('x'))).rejects.toThrow('Clave');
      await expect(adapter.read(key)).rejects.toThrow('Clave');
      await expect(stat(path.join(dir, '..', 'fuera.webp'))).rejects.toThrow();
    },
  );
});
