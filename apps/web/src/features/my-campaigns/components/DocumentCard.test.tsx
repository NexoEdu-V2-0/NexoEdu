import type { MyCampaignDocument, MyEnrollment } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DocumentCard } from './DocumentCard';

const submit = vi.fn();
vi.mock('../api', () => ({
  useSubmitDocument: () => ({ mutateAsync: submit, isPending: false }),
  downloadMyDocument: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function renderCard(overrides: Partial<MyCampaignDocument> = {}) {
  const document: MyCampaignDocument = {
    name: 'Permiso',
    instructions: '',
    mustReturn: true,
    dueDate: '2027-01-30',
    status: null,
    returnReason: null,
    submittedAt: null,
    canSubmit: true,
    hasFile: false,
    ...overrides,
  };
  render(<DocumentCard enrollment={{} as MyEnrollment} document={document} />);
}

const choose = (file: File) =>
  fireEvent.change(screen.getByLabelText('Tu documento'), { target: { files: [file] } });

describe('DocumentCard', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('elige la foto y solo la envía al confirmar', async () => {
    renderCard();
    expect(screen.getByText(/hasta el 30\/01\/2027/)).toBeDefined();
    choose(new File(['x'], 'notas.txt', { type: 'text/plain' }));
    expect(screen.getByRole('alert').textContent).toMatch(/PDF o una foto/);

    const photo = new File(['x'], 'firma.jpg', { type: 'image/jpeg' });
    choose(photo);
    expect(submit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar a mi institución' }));
    await waitFor(() => expect(submit).toHaveBeenCalledWith(photo));
  });

  it('devuelto muestra el motivo y deja subirlo; en revisión no', () => {
    renderCard({ status: 'RETURNED', returnReason: 'No se ve la firma.' });
    expect(screen.getByText('No se ve la firma.')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Subir mi documento' })).toBeDefined();
    cleanup();
    renderCard({ status: 'IN_REVIEW', submittedAt: '2027-01-05T15:00:00.000Z', canSubmit: false });
    expect(screen.queryByRole('button', { name: 'Subir mi documento' })).toBeNull();
  });

  it('si solo se descarga, no pide nada', () => {
    renderCard({ mustReturn: false, dueDate: null, canSubmit: false });
    expect(screen.queryByText('Pendiente')).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});
