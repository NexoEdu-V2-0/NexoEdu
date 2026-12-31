import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { NotFoundPage } from './NotFoundPage';

// Prueba de ejemplo de un componente: sirve de plantilla para las pantallas que vienen.
describe('NotFoundPage', () => {
  it('muestra el mensaje y un enlace para volver al inicio', () => {
    // El Link necesita un router alrededor; MemoryRouter no toca la URL real.
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Esta página no existe' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Volver al inicio' }).getAttribute('href')).toBe('/');
    // Uno para escritorio (arriba) y otro para el celular (al pie).
    for (const logo of screen.getAllByRole('img', { name: 'Alcaldía de Barranquilla' })) {
      expect(logo.getAttribute('src')).toContain('alcaldia-logo-horizontal-negative.svg');
    }
  });
});
