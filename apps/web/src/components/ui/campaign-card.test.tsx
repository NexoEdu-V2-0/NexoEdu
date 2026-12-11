import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CampaignCard } from './campaign-card';

describe('CampaignCard', () => {
  it('muestra "Borrador" para una campaña DRAFT', () => {
    render(<CampaignCard status="DRAFT" title="Demo" description="Demo" />);
    expect(screen.getByText('Borrador')).toBeDefined();
  });

  it('muestra "En curso" para una campaña ACTIVE ya iniciada', () => {
    render(<CampaignCard status="ACTIVE" title="Demo" description="Demo" />);
    expect(screen.getByText('En curso')).toBeDefined();
  });

  it('muestra "Programada" para una campaña ACTIVE que aún no inicia', () => {
    render(<CampaignCard status="ACTIVE" isUpcoming title="Demo" description="Demo" />);
    expect(screen.getByText('Programada')).toBeDefined();
  });

  it('muestra "Finalizada" para una campaña CLOSED, aunque marquen isUpcoming', () => {
    render(<CampaignCard status="CLOSED" isUpcoming title="Demo" description="Demo" />);
    expect(screen.getByText('Finalizada')).toBeDefined();
  });
});
