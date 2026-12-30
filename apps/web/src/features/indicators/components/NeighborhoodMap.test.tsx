import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NeighborhoodMap } from './NeighborhoodMap';

/** Gira la rueda sobre el mapa y dice si se quedó con ella (si no, baja la página). */
const mapTakesWheel = (map: Element) => !fireEvent.wheel(map, { deltaY: -100 });

function renderMap() {
  const { container } = render(
    <NeighborhoodMap
      shapes={[]}
      rows={[]}
      indicator="updated"
      selected={null}
      focus={[]}
      onSelect={vi.fn()}
    />,
  );
  return container.querySelector('.leaflet-container')!;
}

describe('NeighborhoodMap', () => {
  afterEach(cleanup);

  it('usa la rueda para acercar solo entre un clic y la salida del puntero', () => {
    const map = renderMap();
    expect(mapTakesWheel(map)).toBe(false);
    fireEvent.click(map);
    expect(mapTakesWheel(map)).toBe(true);
    fireEvent.mouseLeave(map);
    expect(mapTakesWheel(map)).toBe(false);
  });
});
