import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NeighborhoodRow } from '../district.rules';
import type { NeighborhoodMapProps } from './NeighborhoodMap';
import { NeighborhoodsCard } from './NeighborhoodsCard';

const useNeighborhoodShapes = vi.fn();
vi.mock('../neighborhood-shapes', () => ({
  useNeighborhoodShapes: () => useNeighborhoodShapes(),
}));
// jsdom no dibuja mapas: basta con saber qué recibe y poder "tocar" un barrio.
vi.mock('./NeighborhoodMap', () => ({
  NeighborhoodMap: ({ indicator, focus, onSelect }: NeighborhoodMapProps) => (
    <button type="button" onClick={() => onSelect('rebolo')}>
      mapa {indicator} [{focus.join()}]
    </button>
  ),
}));

const row = (code: string, name: string, overrides: Partial<NeighborhoodRow> = {}) => ({
  id: 1,
  code,
  name,
  locality: 'Suroriente',
  students: 6210,
  freshness: { GREEN: 2546, YELLOW: 2000, RED: 1664 },
  updated: 0.41,
  neither: 0.31,
  neitherHidden: false,
  ...overrides,
});
const rows: NeighborhoodRow[] = [
  row('caribe-verde', 'Caribe Verde', { students: 'LT5', updated: null, neither: null }),
  row('rebolo', 'Rebolo'),
];

function renderCard(shapes: unknown) {
  useNeighborhoodShapes.mockReturnValue(shapes);
  render(<NeighborhoodsCard rows={rows} localityId={null} />);
}
const loaded = { data: [{ code: 'rebolo', name: 'REBOLO', coordinates: [] }], isError: false };

describe('NeighborhoodsCard', () => {
  afterEach(cleanup);

  it('al tocar un barrio muestra su ficha sin mover el mapa', async () => {
    renderCard(loaded);
    fireEvent.click(await screen.findByRole('button', { name: 'mapa updated []' }));
    expect(screen.getByRole('heading', { name: 'Rebolo' })).toBeDefined();
    expect(screen.getByText('6.210')).toBeDefined();
    expect(screen.getByText('31 %')).toBeDefined();
    expect(screen.getByRole('button', { name: 'mapa updated []' })).toBeDefined();
  });

  it('cambia el indicador del mapa y su leyenda', async () => {
    renderCard(loaded);
    fireEvent.click(screen.getByRole('button', { name: '% ni estudia ni trabaja' }));
    expect(await screen.findByRole('button', { name: 'mapa neither []' })).toBeDefined();
    expect(screen.getByText('30 % o más')).toBeDefined();
  });

  it('desde la lista se acerca al barrio, y avisa si no tiene límites', async () => {
    renderCard(loaded);
    fireEvent.click(screen.getByRole('combobox', { name: 'Ir a un barrio' }));
    const option = await screen.findByRole('option', { name: 'Caribe Verde' });
    // El Select solo acepta el clic si el puntero empezó sobre la opción.
    fireEvent.pointerDown(option);
    fireEvent.click(option);
    expect(await screen.findByText('mapa updated [caribe-verde]')).toBeDefined();
    expect(screen.getByText('menos de 5')).toBeDefined();
    expect(screen.getByText(/no sale en el mapa/)).toBeDefined();
  });

  it('cambia a la tabla, y la usa sola si el mapa no carga', () => {
    renderCard(loaded);
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tabla' }));
    expect(screen.getByRole('table')).toBeDefined();
    cleanup();
    renderCard({ data: undefined, isError: true });
    expect(screen.getByRole('table')).toBeDefined();
    expect(screen.getByText(/No pudimos cargar el mapa/)).toBeDefined();
  });
});
