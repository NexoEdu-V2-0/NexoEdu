import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { StorageAdapter } from '../storage.types';

/** Datos para conectarse a cualquier almacenamiento compatible con S3. */
export interface S3StorageOptions {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Minutos que dura una URL firmada. */
  ttlMinutes: number;
}

/**
 * Guarda los archivos en un bucket privado de un almacenamiento compatible con S3 (en
 * pruebas, Supabase Storage). Es el ÚNICO archivo del repo que importa el SDK de AWS
 * (ADR 0016).
 */
export class S3StorageAdapter implements StorageAdapter {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly ttlSeconds: number;

  /**
   * @param options conexión, bucket y vigencia de las URLs.
   * @param client solo para las pruebas; si no llega, se arma con `options`.
   */
  constructor(options: S3StorageOptions, client?: S3Client) {
    this.bucket = options.bucket;
    this.ttlSeconds = options.ttlMinutes * 60;
    this.client =
      client ??
      new S3Client({
        endpoint: options.endpoint,
        region: options.region,
        credentials: {
          accessKeyId: options.accessKeyId,
          secretAccessKey: options.secretAccessKey,
        },
        // Supabase, MinIO y la mayoría de proveedores compatibles necesitan el bucket
        // en la ruta y no como subdominio.
        forcePathStyle: true,
        // Desde 2025 el SDK manda sumas de verificación por defecto y varios proveedores
        // compatibles no las entienden. Así solo las calcula cuando son obligatorias.
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      });
  }

  /** Sube el archivo con su tipo de contenido. */
  async put(key: string, data: Buffer, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: data,
        ContentType: contentType,
      }),
    );
  }

  /** Descarga el archivo, o devuelve `null` si no existe. */
  async read(key: string): Promise<Buffer | null> {
    try {
      const { Body } = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return Body ? Buffer.from(await Body.transformToByteArray()) : null;
    } catch (error) {
      if (error instanceof NoSuchKey) return null;
      throw error;
    }
  }

  /** URL firmada de solo lectura para ese único archivo; el bucket sigue privado. */
  getSignedUrl(key: string): Promise<string> {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
      expiresIn: this.ttlSeconds,
    });
  }

  /** Borra el archivo. S3 responde bien aunque no exista. */
  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
