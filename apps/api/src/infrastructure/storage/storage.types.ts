/** Lo que tiene que saber hacer cualquier adaptador de almacenamiento (ADR 0012). */
export interface StorageAdapter {
  /** Guarda el archivo bajo la clave; si ya existía, lo reemplaza. */
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  /** Trae los bytes del archivo, o `null` si no existe. */
  read(key: string): Promise<Buffer | null>;
  /** URL de solo lectura para ese único archivo, que vence a los `STORAGE_SIGNED_URL_TTL_MINUTES`. */
  getSignedUrl(key: string): Promise<string>;
  /** Borra el archivo. Si no existe no es un error. */
  delete(key: string): Promise<void>;
}
