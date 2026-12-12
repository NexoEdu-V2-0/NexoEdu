import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FreshnessChip } from './freshness-chip';

describe('FreshnessChip', () => {
  it('muestra el texto correcto para estado GREEN', () => {
    render(<FreshnessChip status="GREEN" />);
    expect(screen.getByText('Actualizado')).toBeDefined();
  });

  it('muestra el texto correcto para estado YELLOW', () => {
    render(<FreshnessChip status="YELLOW" />);
    expect(screen.getByText('Por actualizar')).toBeDefined();
  });

  it('muestra el texto correcto para estado RED', () => {
    render(<FreshnessChip status="RED" />);
    expect(screen.getByText('Desactualizado')).toBeDefined();
  });
});
