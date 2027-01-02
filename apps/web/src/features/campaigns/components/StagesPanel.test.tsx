import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCampaign, buildStages } from '../testing';
import { StagesPanel } from './StagesPanel';

const advance = vi.fn();
const update = vi.fn();
vi.mock('../api', () => ({
  useAdvanceStage: () => ({ mutateAsync: advance }),
  useUpdateCampaign: () => ({ mutateAsync: update }),
}));
vi.mock('@/features/support/components/HideInSupport', () => ({
  HideInSupport: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const message = () => screen.getByLabelText(/^Mensaje para los inscritos/);

describe('StagesPanel', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('pasa a la etapa siguiente con su mensaje y el correo opcional', async () => {
    render(<StagesPanel campaign={buildCampaign({ stages: buildStages(1) })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pasar a la etapa 3' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pasar de etapa y avisar' }));
    expect(await screen.findByText('Escribe el mensaje para los inscritos.')).toBeDefined();

    fireEvent.change(message(), { target: { value: 'Gracias por participar.' } });
    fireEvent.click(screen.getByLabelText(/^Enviar también un correo/));
    fireEvent.click(screen.getByRole('button', { name: 'Pasar de etapa y avisar' }));
    await waitFor(() =>
      expect(advance).toHaveBeenCalledWith({
        fromStage: 1,
        message: 'Gracias por participar.',
        link: null,
        estimatedEndDate: null,
        sendEmail: true,
      }),
    );
  });

  it('corrige el mensaje de la etapa actual sin tocar las demás', async () => {
    render(<StagesPanel campaign={buildCampaign({ stages: buildStages(1) })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar el mensaje actual' }));
    fireEvent.change(message(), { target: { value: 'Revisamos hasta el viernes.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar mensaje' }));
    await waitFor(() => expect(update).toHaveBeenCalledOnce());
    const [[{ stages }]] = update.mock.calls[0]!;
    expect(stages.map((stage: { message: string }) => stage.message)).toEqual([
      '',
      'Revisamos hasta el viernes.',
      '',
    ]);
    expect(advance).not.toHaveBeenCalled();
  });

  it('en la última no se avanza y en un borrador no hay acciones', () => {
    render(<StagesPanel campaign={buildCampaign({ stages: buildStages(2) })} />);
    expect(screen.queryByRole('button', { name: /Pasar a la etapa/ })).toBeNull();
    cleanup();
    render(<StagesPanel campaign={buildCampaign({ status: 'DRAFT', stages: buildStages(0) })} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
