import { describe, expect, it, vi } from 'vitest';
import type { OneTimeTokenRepository } from './one-time-token.repository';
import { hashToken, OneTimeTokenService } from './one-time-token.service';

function setup() {
  const repository = {
    replace: vi.fn().mockResolvedValue(true),
    markUsed: vi.fn(),
    hasValid: vi.fn(),
    closeAll: vi.fn(),
    closeByHash: vi.fn(),
  };
  const service = new OneTimeTokenService(repository as unknown as OneTimeTokenRepository);
  return { service, repository };
}

describe('OneTimeTokenService', () => {
  it('genera 32 bytes aleatorios y solo guarda su SHA-256', async () => {
    const { service, repository } = setup();
    const token = await service.issue('u-1', 'ACTIVATION', 1000);
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    const [userId, purpose, storedHash] = repository.replace.mock.calls[0] as [
      string,
      string,
      string,
    ];
    expect({ userId, purpose }).toEqual({ userId: 'u-1', purpose: 'ACTIVATION' });
    expect(storedHash).toBe(hashToken(token));
    expect(storedHash).not.toContain(token);
  });

  it('cada token es distinto', async () => {
    const { service } = setup();
    const tokens = await Promise.all([1, 2, 3].map(() => service.issue('u-1', 'ACTIVATION', 1)));
    expect(new Set(tokens).size).toBe(3);
  });

  it('pone el vencimiento según el ttl', async () => {
    const { service, repository } = setup();
    const before = Date.now();
    await service.issue('u-1', 'ACTIVATION', 60_000);
    const expiresAt = repository.replace.mock.calls[0]?.[3] as Date;
    expect(expiresAt.getTime() - before).toBeGreaterThanOrEqual(60_000);
    expect(expiresAt.getTime() - before).toBeLessThan(65_000);
  });

  it('devuelve 410 si la cuenta dejó de admitir una invitación', async () => {
    const { service, repository } = setup();
    repository.replace.mockResolvedValue(false);
    await expect(service.issue('u-1', 'ACTIVATION', 1000)).rejects.toMatchObject({
      status: 410,
    });
  });

  it('cierra solo el hash emitido si falla la entrega del enlace', async () => {
    const { service, repository } = setup();
    const error = new Error('No se pudo enviar');
    const deliver = vi.fn<(token: string) => Promise<void>>().mockRejectedValue(error);

    await expect(service.issue('u-1', 'PASSWORD_RESET', 60_000, deliver)).rejects.toBe(error);

    const token = deliver.mock.calls[0]![0];
    expect(repository.replace).toHaveBeenCalledWith(
      'u-1',
      'PASSWORD_RESET',
      hashToken(token),
      expect.any(Date),
      'ACTIVE',
    );
    expect(repository.closeByHash).toHaveBeenCalledExactlyOnceWith(hashToken(token));
    expect(repository.closeAll).not.toHaveBeenCalled();
  });

  it('consume busca por hash y devuelve el usuario', async () => {
    const { service, repository } = setup();
    repository.markUsed.mockResolvedValue('u-9');
    await expect(service.consume('abc', 'ACTIVATION')).resolves.toBe('u-9');
    expect(repository.markUsed).toHaveBeenCalledWith(
      hashToken('abc'),
      'ACTIVATION',
      expect.any(Date),
    );
  });

  it('consume rechaza con 400 un token inválido, usado o vencido', async () => {
    const { service, repository } = setup();
    repository.markUsed.mockResolvedValue(null);
    await expect(service.consume('abc', 'ACTIVATION')).rejects.toMatchObject({ status: 400 });
  });
});
