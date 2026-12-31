import type { MyCampaignCard } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { MyCampaignsPage } from './MyCampaignsPage';

const useMyCampaigns = vi.fn<() => unknown>();
const enroll = vi.fn();
const update = vi.fn();
// Se puede cambiar dentro de una prueba, como cuando la API devuelve el perfil nuevo.
let student: Record<string, unknown>;
const STUDENT = {
  firstNames: 'Ana María',
  email: 'ana@example.test',
  phone: null,
  address: null,
  localityId: 1,
  freshness: 'RED',
  dataUpdatedAt: null,
};
vi.mock('@/features/my-campaigns/api', () => ({
  useMyCampaigns: () => useMyCampaigns(),
  useEnroll: () => ({ mutateAsync: enroll, isPending: false }),
  useUpdateCampaignData: () => ({ mutateAsync: update, isPending: false }),
}));
vi.mock('@/features/students/api', () => ({
  useMyStudent: () => ({ data: student }),
}));
vi.mock('@/features/catalogs/api', () => ({
  useCatalogs: () => ({ data: { localities: [], neighborhoods: [] } }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function card(overrides: Partial<MyCampaignCard> = {}): MyCampaignCard {
  return {
    origin: 'INSTITUTIONAL',
    id: 'c1',
    title: 'Contacto 2026',
    description: 'Revisa tus datos.',
    category: 'DATA_UPDATE',
    startsAt: '2026-12-12T05:00:00.000Z',
    endsAt: '2027-02-01T04:59:59.000Z',
    isSystemCampaign: false,
    fieldsToUpdate: ['email', 'phone'],
    imageUrl: null,
    enrollmentStatus: null,
    ...overrides,
  };
}

function renderPage(campaigns: MyCampaignCard[]) {
  useMyCampaigns.mockReturnValue({ data: campaigns, isPending: false, isError: false });
  render(
    <MemoryRouter>
      <MyCampaignsPage />
    </MemoryRouter>,
  );
}

describe('MyCampaignsPage', () => {
  beforeEach(() => {
    student = STUDENT;
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('inscribe, abre el formulario ya lleno y confirma solo lo que pide la campaña', async () => {
    enroll.mockResolvedValue(card({ enrollmentStatus: 'ENROLLED' }));
    update.mockImplementation(async () => {
      student = { ...STUDENT, freshness: 'GREEN', dataUpdatedAt: '2026-12-31T15:00:00.000Z' };
      return card({ enrollmentStatus: 'UPDATED' });
    });
    renderPage([card()]);
    expect(screen.getByText('Hasta 31/01/2027')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Inscribirme en Contacto 2026' }));

    const email = await screen.findByLabelText(/^Correo electrónico/);
    expect((email as HTMLInputElement).value).toBe('ana@example.test');
    expect(screen.queryByLabelText(/^Dirección/)).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('¡Listo, Ana! Quedaste inscrito.');
    expect(screen.queryByLabelText(/^Vigencia/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y confirmar' }));
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({ email: 'ana@example.test', phone: null }),
    );
    expect(await screen.findByText('¡Listo, Ana!')).toBeDefined();
    // La etiqueta de antes es solo adorno; la que se lee es la nueva.
    expect(screen.getByLabelText('Vigencia: Actualizado').closest('[aria-hidden]')).toBeNull();
    expect(
      screen.getByLabelText('Vigencia: Desactualizado').closest('[aria-hidden]'),
    ).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('no muestra la vigencia si la API no devolvió una actualización nueva', async () => {
    update.mockResolvedValue(card({ enrollmentStatus: 'UPDATED' }));
    renderPage([card({ enrollmentStatus: 'ENROLLED' })]);
    fireEvent.click(screen.getByRole('button', { name: /Completar mis datos/ }));
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar y confirmar' }));
    expect(await screen.findByText('¡Listo, Ana!')).toBeDefined();
    expect(screen.queryByLabelText(/^Vigencia/)).toBeNull();
  });

  it('con "Ninguna" esconde lugar y fecha', async () => {
    update.mockResolvedValue(card());
    renderPage([
      card({
        enrollmentStatus: 'ENROLLED',
        fieldsToUpdate: ['occupationStatus', 'studyPlace', 'studySince', 'workPlace', 'workSince'],
      }),
    ]);
    fireEvent.click(screen.getByRole('button', { name: /Completar mis datos/ }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Estudio y trabajo' }));
    expect(screen.getByLabelText(/^Dónde estudias/)).toBeDefined();
    expect(screen.getByLabelText(/^Dónde trabajas/)).toBeDefined();
    fireEvent.click(screen.getByRole('radio', { name: 'Ninguna' }));
    expect(screen.queryByLabelText(/^Dónde/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y confirmar' }));
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        occupationStatus: 'NEITHER',
        studyPlace: null,
        studySince: null,
        workPlace: null,
        workSince: null,
      }),
    );
  });

  it('muestra el error de la API junto al campo y no cierra', async () => {
    update.mockRejectedValue(
      new ApiError(400, {
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: 'Revisa los datos.',
        correlationId: 'x',
        details: [{ field: 'phone', message: 'El teléfono no es válido.' }],
      }),
    );
    renderPage([card({ enrollmentStatus: 'ENROLLED' })]);
    fireEvent.click(screen.getByRole('button', { name: /Completar mis datos/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar y confirmar' }));
    expect(await screen.findByText('El teléfono no es válido.')).toBeDefined();
    expect(screen.getByRole('dialog')).toBeDefined();
  });

  it('una ya actualizada no ofrece botón, y sin campañas lo explica', () => {
    renderPage([card({ enrollmentStatus: 'UPDATED', endsAt: null })]);
    expect(screen.getByText('Actualizaste tus datos')).toBeDefined();
    expect(screen.getByText('Sin fecha de cierre')).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    renderPage([]);
    expect(screen.getByText('Por ahora no tienes campañas')).toBeDefined();
  });
});
