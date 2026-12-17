import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildSignedPath, isValidStorageKey } from '../storage.rules';
import type { StorageAdapter } from '../storage.types';

/**
 * Guarda los archivos en una carpeta del servidor (en Docker, un volumen). Es el
 * adaptador por defecto en desarrollo y el natural en los servidores de la Alcaldía.
 */
export class LocalStorageAdapter implements StorageAdapter {
  private readonly baseDir: string;

  constructor(
    baseDir: string,
    private readonly signingSecret: string,
    private readonly ttlMinutes: number,
  ) {
    this.baseDir = path.resolve(baseDir);
  }

  /** Crea las carpetas que falten y escribe el archivo. */
  async put(key: string, data: Buffer): Promise<void> {
    const file = this.pathFor(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
  }

  /** Enlace `/api/files/<clave>?exp&sig` que atiende `FilesController`. */
  getSignedUrl(key: string): Promise<string> {
    this.pathFor(key);
    return Promise.resolve(buildSignedPath(key, this.signingSecret, this.ttlMinutes, Date.now()));
  }

  /** Borra el archivo; `force` evita el error si ya no estaba. */
  async delete(key: string): Promise<void> {
    await rm(this.pathFor(key), { force: true });
  }

  /** Lee el archivo, o devuelve `null` si no existe. */
  async read(key: string): Promise<Buffer | null> {
    try {
      return await readFile(this.pathFor(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  // Doble candado: la clave tiene que tener la forma esperada y el resultado no puede
  // salirse de la carpeta base.
  private pathFor(key: string): string {
    const file = path.resolve(this.baseDir, key);
    if (!isValidStorageKey(key) || !file.startsWith(this.baseDir + path.sep)) {
      throw new Error('Clave de almacenamiento inválida');
    }
    return file;
  }
}
