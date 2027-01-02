import type { CampaignDocumentSubmission } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCampaign } from '../testing';
import { DocumentPanel } from './DocumentPanel';

const useDocumentReview = vi.fn<(...args: unknown[]) => unknown>();
const review = vi.fn();
let readOnly = false;
vi.mock('../api', () => ({
  useDocumentReview: (...args: unknown[]) => useDocumentReview(...args),
  useReviewSubmission: () => ({ mutateAsync: review, isPending: false }),
  useSubmissionPhoto: () => ({ data: undefined, isError: false }),
  downloadCampaignDocument: vi.fn(),
  downloadSubmission: vi.fn(),
}));
vi.mock('@/lib/support/use-support-mode', () => ({ useReadOnly: () => readOnly }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const document = { name: 'Permiso', instructions: '', mustReturn: true, dueDate: null };
const student = (overrides: Partial<CampaignDocumentSubmission>): CampaignDocumentSubmission => ({
  studentId: 's1',
  firstNames: 'Camila',
  lastNames: 'Torres',
  gradeCode: '9',
  groupName: 'A',
  status: 'IN_REVIEW',
  returnReason: null,
  submittedAt: '2027-01-05T15:00:00.000Z',
  reviewedAt: null,
  fileKind: 'PDF',
  ...overrides,
});

function renderPanel() {
  const items = [
    student({}),
    student({ studentId: 's2', lastNames: 'Gómez', status: null, submittedAt: null }),
  ];
  useDocumentReview.mockReturnValue({
    data: {
      pending: 1,
      inReview: 1,
      approved: 0,
      returned: 0,
      students: { items, total: 2, page: 1, pageSize: 10 },
    },
  });
  render(<DocumentPanel campaign={buildCampaign({ document })} document={document} grades={[]} />);
}

describe('DocumentPanel', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    readOnly = false;
  });

  it('para devolverlo exige el motivo', async () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: /Torres, Camila/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Devolver con un motivo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Devolver y avisar' }));
    expect(screen.getByText('Escribe por qué lo devuelves.')).toBeDefined();
    expect(review).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/^Motivo/), { target: { value: 'Falta la firma.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Devolver y avisar' }));
    await waitFor(() =>
      expect(review).toHaveBeenCalledWith({ status: 'RETURNED', reason: 'Falta la firma.' }),
    );
  });

  it('lo aprueba, y al que no lo ha enviado no lo puede abrir', async () => {
    renderPanel();
    expect(screen.getByRole('button', { name: /Gómez/ }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Torres, Camila/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar' }));
    await waitFor(() => expect(review).toHaveBeenCalledWith({ status: 'APPROVED' }));
  });

  it('en modo soporte ni siquiera pide los documentos', () => {
    readOnly = true;
    renderPanel();
    expect(useDocumentReview).not.toHaveBeenCalled();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
