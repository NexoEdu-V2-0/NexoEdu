import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BrandStripe } from './brand-stripe';

describe('BrandStripe', () => {
  afterEach(() => {
    cleanup();
  });

  it('por defecto es azul y de 6 px', () => {
    const { container } = render(<BrandStripe />);
    const stripe = container.firstElementChild as HTMLElement;

    expect(stripe.style.height).toBe('6px');
    expect(stripe.firstElementChild?.className).toContain('bg-baq-blue-600');
  });

  it('la variante roja cambia solo el primer tercio y respeta el grosor', () => {
    const { container } = render(<BrandStripe variant="red" thickness={12} />);
    const stripe = container.firstElementChild as HTMLElement;

    expect(stripe.style.height).toBe('12px');
    expect(stripe.children[0]?.className).toContain('bg-status-danger');
    expect(stripe.children[1]?.className).toContain('bg-baq-yellow-400');
    expect(stripe.children[2]?.className).toContain('bg-baq-green-500');
  });
});
