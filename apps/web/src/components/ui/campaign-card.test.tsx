import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CampaignCard } from './campaign-card';

const base = { title: 'Demo', description: 'Texto', dates: 'Hasta 31/01/2027' };

describe('CampaignCard', () => {
  afterEach(cleanup);

  it('muestra título, badges, fechas y acciones', () => {
    render(
      <CampaignCard {...base} badges={<span>Institucional</span>}>
        <button type="button">Ver</button>
      </CampaignCard>,
    );
    expect(screen.getByRole('heading', { name: 'Demo' })).toBeDefined();
    expect(screen.getByText('Institucional')).toBeDefined();
    expect(screen.getByText('Hasta 31/01/2027')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Ver' })).toBeDefined();
  });

  it('usa el fondo por defecto si no hay imagen', () => {
    const { container } = render(<CampaignCard {...base} imageUrl={null} />);
    expect(container.querySelector('[data-slot="campaign-cover"]')).not.toBeNull();
    expect(container.querySelector('img')).toBeNull();
  });

  it('pinta la portada cuando llega la URL', () => {
    const { container } = render(<CampaignCard {...base} imageUrl="/api/files/demo.webp" />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/api/files/demo.webp');
  });

  it('abre la imagen completa al pulsar la portada, sin enviar el formulario', async () => {
    const onSubmit = vi.fn();
    render(
      <form onSubmit={onSubmit}>
        <CampaignCard {...base} imageUrl="/api/files/demo.webp" />
      </form>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ver la imagen completa de Demo' }));
    const full = await screen.findByRole('img', { name: 'Imagen de la campaña Demo' });
    expect(full.getAttribute('src')).toBe('/api/files/demo.webp');
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
