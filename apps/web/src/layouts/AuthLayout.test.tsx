import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AuthLayout } from './AuthLayout';

// El carrete pinta en un canvas, que jsdom no trae.
vi.mock('@/components/auth/PhotoReel', () => ({ PhotoReel: () => null }));

describe('AuthLayout', () => {
  it('muestra el logo de la Alcaldía en su versión blanca', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthLayout />
      </MemoryRouter>,
    );

    // Uno para escritorio (junto a NexoEdu) y otro para el celular (al pie).
    const logos = screen.getAllByRole('img', { name: 'Alcaldía de Barranquilla' });
    expect(logos).toHaveLength(2);
    for (const logo of logos) {
      expect(logo.getAttribute('src')).toContain('alcaldia-logo-horizontal-negative.svg');
    }
  });
});
