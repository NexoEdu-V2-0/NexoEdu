import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Ring } from './Ring';

const CIRCUMFERENCE = 2 * Math.PI * 58;

/** Largo que se ve de un tramo: el trazo más las dos puntas redondas. */
function drawnRatio(ratio: number): number {
  const { container } = render(
    <Ring segments={[{ key: 'a', ratio, className: 'x' }]} value="" thickness={14} />,
  );
  const arc = container.querySelectorAll('circle')[1]!;
  const length = Number(arc.getAttribute('stroke-dasharray')!.split(' ')[0]);
  const caps = arc.getAttribute('stroke-linecap') === 'round' ? 14 : 0;
  return (length + caps) / CIRCUMFERENCE;
}

describe('Ring', () => {
  afterEach(cleanup);

  it('dibuja la misma proporción que el número, contando las puntas', () => {
    expect(drawnRatio(0.15)).toBeCloseTo(0.15, 2);
    expect(drawnRatio(1)).toBeCloseTo(1, 2);
  });
});
