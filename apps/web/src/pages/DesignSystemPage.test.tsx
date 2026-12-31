import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { DesignSystemPage } from './DesignSystemPage';

function renderVitrina() {
  render(
    <MemoryRouter>
      <DesignSystemPage />
    </MemoryRouter>,
  );
}

describe('DesignSystemPage', () => {
  afterEach(() => {
    cleanup();
  });

  it('muestra el layout de escritorio con sidebar y cabecera', () => {
    renderVitrina();

    const desktop = screen.getByRole('group', { name: 'Vista de escritorio' });
    expect(within(desktop).getByRole('navigation', { name: 'Menú principal' })).toBeDefined();
    expect(within(desktop).getByRole('button', { name: 'Nueva institución' })).toBeDefined();
  });

  it('permite colapsar el sidebar desde el layout', () => {
    renderVitrina();
    const desktop = screen.getByRole('group', { name: 'Vista de escritorio' });

    fireEvent.click(within(desktop).getByRole('button', { name: 'Contraer menú' }));

    expect(within(desktop).getByRole('img', { name: 'Isotipo NexoEdu' })).toBeDefined();
  });

  it('abre y cierra el menú dentro del marco del celular', async () => {
    renderVitrina();
    const phone = screen.getByRole('group', { name: 'Vista de celular' });

    fireEvent.click(within(phone).getByRole('button', { name: 'Abrir menú' }));
    const drawer = await screen.findByRole('dialog');
    fireEvent.click(within(drawer).getByRole('button', { name: 'Cerrar menú' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
