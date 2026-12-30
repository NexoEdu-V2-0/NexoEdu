import { toast } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './client';
import { isMissingRecord, toastApiError } from './errors';
import { shouldRetry } from './query-retry';

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

describe('toastApiError', () => {
  afterEach(() => {
    vi.mocked(toast.error).mockClear();
  });

  it('muestra el mensaje en español que manda la API', () => {
    const error = new ApiError(409, {
      statusCode: 409,
      code: 'CONFLICT',
      message: 'Ya existe un colegio con ese código DANE.',
      correlationId: 'c-1',
    });

    toastApiError(error);

    expect(toast.error).toHaveBeenCalledWith('Ya existe un colegio con ese código DANE.');
  });

  it('usa un mensaje genérico si el error no viene de la API', () => {
    toastApiError(new TypeError('Failed to fetch'));

    expect(toast.error).toHaveBeenCalledWith('Algo salió mal. Intenta de nuevo en un momento.');
  });
});

describe('isMissingRecord', () => {
  const apiError = (status: number) =>
    new ApiError(status, {
      statusCode: status,
      code: 'VALIDATION_FAILED',
      message: 'x',
      correlationId: 'c-3',
    });

  it('cuenta el 404 y el 400 de un id mal escrito', () => {
    expect(isMissingRecord(apiError(404))).toBe(true);
    expect(isMissingRecord(apiError(400))).toBe(true);
  });

  it('no cuenta los fallos de red, de servidor ni de permisos', () => {
    expect(isMissingRecord(new TypeError('Failed to fetch'))).toBe(false);
    expect(isMissingRecord(apiError(500))).toBe(false);
    expect(isMissingRecord(apiError(403))).toBe(false);
    expect(isMissingRecord(null)).toBe(false);
  });
});

describe('shouldRetry', () => {
  const notFound = new ApiError(404, {
    statusCode: 404,
    code: 'NOT_FOUND',
    message: 'No existe.',
    correlationId: 'c-2',
  });

  it('no reintenta los errores 4xx', () => {
    expect(shouldRetry(0, notFound)).toBe(false);
  });

  it('reintenta fallos de red y 5xx hasta dos veces', () => {
    const networkError = new TypeError('Failed to fetch');
    expect(shouldRetry(0, networkError)).toBe(true);
    expect(shouldRetry(1, networkError)).toBe(true);
    expect(shouldRetry(2, networkError)).toBe(false);
  });
});
