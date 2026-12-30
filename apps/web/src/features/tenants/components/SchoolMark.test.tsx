import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SchoolMark } from './SchoolMark';

// El escudo es decorativo (alt vacío), así que no tiene rol: lo buscamos por etiqueta.
const logo = (container: HTMLElement) => container.querySelector('img');

describe('SchoolMark', () => {
  afterEach(() => {
    cleanup();
  });

  it('sin escudo muestra las iniciales', () => {
    const { container } = render(<SchoolMark name="IED Rebolo" logoUrl={null} />);

    expect(screen.getByText('IR')).toBeTruthy();
    expect(logo(container)).toBeNull();
  });

  it('si el escudo no carga muestra las iniciales', () => {
    const { container } = render(<SchoolMark name="IED Rebolo" logoUrl="/roto.png" />);

    fireEvent.error(logo(container)!);

    expect(screen.getByText('IR')).toBeTruthy();
    expect(logo(container)).toBeNull();
  });

  it('vuelve a intentar cuando cambia el escudo', () => {
    const { container, rerender } = render(<SchoolMark name="IED Rebolo" logoUrl="/roto.png" />);
    fireEvent.error(logo(container)!);

    rerender(<SchoolMark name="IED Rebolo" logoUrl="/nuevo.png" />);

    expect(logo(container)?.getAttribute('src')).toBe('/nuevo.png');
  });
});
