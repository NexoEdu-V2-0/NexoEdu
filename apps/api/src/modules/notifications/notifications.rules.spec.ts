import { describe, expect, it } from 'vitest';
import {
  NOTIFY_MANY_CHUNK_SIZE,
  chunk,
  isInternalLink,
  normalizeNotificationInput,
} from './notifications.rules';

describe('isInternalLink', () => {
  it.each(['/campaigns/1', '/', '/me/campaigns?origin=DISTRICT#top'])('acepta %s', (link) => {
    expect(isInternalLink(link)).toBe(true);
  });

  it.each([
    '//evil.com',
    '/\\evil.com',
    'http://x',
    'https://x.com/a',
    'javascript:alert(1)',
    'campaigns',
    '',
    '/a b',
    '/a\nb',
    '/a\tb',
    '/a\u0000b',
  ])('rechaza %j', (link) => {
    expect(isInternalLink(link)).toBe(false);
  });

  it('rechaza un enlace más largo que el máximo', () => {
    expect(isInternalLink(`/${'a'.repeat(299)}`)).toBe(true);
    expect(isInternalLink(`/${'a'.repeat(300)}`)).toBe(false);
  });
});

describe('normalizeNotificationInput', () => {
  const base = { type: 'CAMPAIGN_NEW', title: 'Hola', body: 'Mensaje' } as const;

  it('recorta los textos y deja en null lo que no viene', () => {
    expect(normalizeNotificationInput({ ...base, title: '  Hola ', body: ' Mensaje\n' })).toEqual({
      type: 'CAMPAIGN_NEW',
      title: 'Hola',
      body: 'Mensaje',
      link: null,
      tenantId: null,
    });
  });

  it('conserva el enlace interno y el colegio', () => {
    const result = normalizeNotificationInput({ ...base, link: ' /campaigns/1 ', tenantId: 't-1' });
    expect(result.link).toBe('/campaigns/1');
    expect(result.tenantId).toBe('t-1');
  });

  it('trata un enlace en blanco como sin enlace', () => {
    expect(normalizeNotificationInput({ ...base, link: '   ' }).link).toBeNull();
  });

  it('rechaza título o cuerpo vacíos o demasiado largos', () => {
    expect(() => normalizeNotificationInput({ ...base, title: '   ' })).toThrow();
    expect(() => normalizeNotificationInput({ ...base, title: 'a'.repeat(121) })).toThrow();
    expect(() => normalizeNotificationInput({ ...base, body: '' })).toThrow();
    expect(() => normalizeNotificationInput({ ...base, body: 'a'.repeat(501) })).toThrow();
    expect(normalizeNotificationInput({ ...base, title: 'a'.repeat(120) }).title).toHaveLength(120);
  });

  it('rechaza un enlace externo', () => {
    expect(() => normalizeNotificationInput({ ...base, link: '//evil.com' })).toThrow(
      /ruta interna/,
    );
  });
});

describe('chunk', () => {
  it('parte la lista en lotes del tamaño pedido', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it('devuelve una lista vacía si no hay elementos', () => {
    expect(chunk([], 3)).toEqual([]);
  });

  it('no acepta un tamaño inválido', () => {
    expect(() => chunk([1], 0)).toThrow();
    expect(() => chunk([1], 1.5)).toThrow();
  });

  it('el lote de notifyMany es de mil', () => {
    expect(NOTIFY_MANY_CHUNK_SIZE).toBe(1000);
  });
});
