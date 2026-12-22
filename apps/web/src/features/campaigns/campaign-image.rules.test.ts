import { describe, expect, it } from 'vitest';
import { campaignImageError, imageSizeLabel } from './campaign-image.rules';

describe('portada', () => {
  it('acepta JPG, PNG y WebP de hasta 2 MB', () => {
    const file = (type: string, size = 10) => new File([new Uint8Array(size)], 'a', { type });
    expect(campaignImageError(file('image/webp'))).toBeNull();
    expect(campaignImageError(file('image/png', 2 * 1024 * 1024))).toBeNull();
    expect(campaignImageError(file('image/gif'))).toContain('JPG, PNG o WebP');
    expect(campaignImageError(file('image/png', 2 * 1024 * 1024 + 1))).toContain('2 MB');
  });

  it('muestra el peso', () => {
    expect(imageSizeLabel(1.4 * 1024 * 1024)).toBe('1,4 MB');
    expect(imageSizeLabel(212 * 1024)).toBe('212 KB');
  });
});
