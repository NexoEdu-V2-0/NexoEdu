import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { describe, expect, it, vi } from 'vitest';
import { buildCampaignImageKey } from '../storage.rules';
import { S3StorageAdapter } from './s3-storage.adapter';

const OPTIONS = {
  endpoint: 'https://proyecto.example.com/storage/v1/s3',
  region: 'us-east-1',
  bucket: 'campaign-images',
  accessKeyId: 'clave-de-prueba',
  secretAccessKey: 'secreto-de-prueba',
  ttlMinutes: 15,
};

/** Cliente con `send` simulado, para revisar qué se manda sin tocar la red. */
function fakeClient() {
  const client = new S3Client({ region: OPTIONS.region });
  const send = vi.spyOn(client, 'send').mockImplementation(() => Promise.resolve({}));
  return { adapter: new S3StorageAdapter(OPTIONS, client), send };
}

describe('S3StorageAdapter', () => {
  it('sube el archivo con su bucket, clave, contenido y tipo', async () => {
    const { adapter, send } = fakeClient();
    const key = buildCampaignImageKey('district');
    const data = Buffer.from('hola');
    await adapter.put(key, data, 'image/webp');

    const command = send.mock.calls[0]?.[0];
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command?.input).toEqual({
      Bucket: 'campaign-images',
      Key: key,
      Body: data,
      ContentType: 'image/webp',
    });
  });

  it('borra el archivo por su clave', async () => {
    const { adapter, send } = fakeClient();
    const key = buildCampaignImageKey('district');
    await adapter.delete(key);

    const command = send.mock.calls[0]?.[0];
    expect(command).toBeInstanceOf(DeleteObjectCommand);
    expect(command?.input).toEqual({ Bucket: 'campaign-images', Key: key });
  });

  it('firma una URL de lectura que vence según el TTL', async () => {
    // Firmar no necesita red: basta con las credenciales, así que sirven unas falsas.
    const key = buildCampaignImageKey('district');
    const url = new URL(await new S3StorageAdapter(OPTIONS).getSignedUrl(key));

    expect(url.origin).toBe('https://proyecto.example.com');
    expect(url.pathname).toBe(`/storage/v1/s3/campaign-images/${key}`);
    expect(url.searchParams.get('X-Amz-Expires')).toBe('900');
    expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
  });
});
