import { describe, expect, it } from 'vitest';
import { reelLayers } from './photo-reel.rules';

describe('reelLayers', () => {
  it('arranca con la primera foto sola y sin acercar', () => {
    expect(reelLayers(0, 13)).toEqual([{ index: 0, zoom: 1, opacity: 1 }]);
  });

  it('durante el fundido dibuja la que sale debajo y la que entra encima', () => {
    const layers = reelLayers(5.25, 13);

    expect(layers.map((layer) => layer.index)).toEqual([0, 1]);
    expect(layers[0]?.opacity).toBe(1);
    expect(layers[1]?.opacity).toBeCloseTo(0.5);
  });

  it('al cambiar de foto el acercamiento sigue donde iba, sin saltos', () => {
    const before = reelLayers(5.999, 13)[1];
    const after = reelLayers(6, 13)[0];

    expect(after?.index).toBe(1);
    expect(after?.zoom).toBeCloseTo(before?.zoom ?? 0, 3);
  });

  it('después de la última vuelve a la primera', () => {
    expect(reelLayers(3 * 6 - 0.5, 3).map((layer) => layer.index)).toEqual([2, 0]);
    expect(reelLayers(3 * 6, 3)[0]?.index).toBe(0);
  });
});
