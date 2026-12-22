import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  afterEach(() => {
    cleanup();
  });

  it('muestra el título y el enlace de volver sin dibujar la franja', () => {
    const { container } = render(
      <MemoryRouter>
        <PageHeader title="Carga masiva" back={{ to: '/admin/imports', label: 'Volver' }} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Carga masiva' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver' }).getAttribute('href')).toBe(
      '/admin/imports',
    );
    expect(container.querySelector('[data-variant]')).toBeNull();
  });
});
