import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  afterEach(() => {
    cleanup();
  });

  it('usa la franja roja bajo la cabecera azul del celular y la azul en escritorio', () => {
    const { container } = render(
      <MemoryRouter>
        <PageHeader title="Carga masiva" />
      </MemoryRouter>,
    );

    const red = container.querySelector('[data-variant="red"]');
    const blue = container.querySelector('[data-variant="blue"]');
    expect(red?.className).toContain('lg:hidden');
    expect(blue?.className).toContain('hidden');
    expect(blue?.className).toContain('lg:flex');
  });
});
