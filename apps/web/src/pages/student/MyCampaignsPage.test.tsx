import type { MyCampaignCard, MyEnrollment } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildStages } from '@/features/campaigns/testing';
import { ApiError } from '@/lib/api/client';
import { MyCampaignsPage } from './MyCampaignsPage';

const useMyCampaigns = vi.fn<() => unknown>();
const useMyEnrollments = vi.fn<() => unknown>();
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
  useMyEnrollments: () => useMyEnrollments(),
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

function enrollment(overrides: Partial<MyEnrollment> = {}): MyEnrollment {
  return {
    ...card(),
    enrollmentStatus: 'ENROLLED',
    status: 'ACTIVE',
    enrolledAt: '2027-01-03T15:00:00.000Z',
    enrollmentUpdatedAt: '2027-01-04T15:00:00.000Z',
    canUpdateData: true,
    stages: [],
    document: null,
    ...overrides,
  };
}

function renderPage(campaigns: MyCampaignCard[], enrollments: MyEnrollment[] = []) {
  useMyCampaigns.mockReturnValue({ data: campaigns, isPending: false, isError: false });
  useMyEnrollments.mockReturnValue({ data: enrollments, isPending: false, isError: false });
  render(
    <MemoryRouter initialEntries={[campaigns.length > 0 ? '/' : '/?tab=inscripciones']}>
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
    // Recién inscrito queda en la otra pestaña.
    expect(
      screen.getByRole('tab', { name: /Mis inscripciones/ }).getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('no muestra la vigencia si la API no devolvió una actualización nueva', async () => {
    update.mockResolvedValue(card({ enrollmentStatus: 'UPDATED' }));
    renderPage([], [enrollment()]);
    fireEvent.click(screen.getByRole('button', { name: /Completar mis datos/ }));
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar y confirmar' }));
    expect(await screen.findByText('¡Listo, Ana!')).toBeDefined();
    expect(screen.queryByLabelText(/^Vigencia/)).toBeNull();
  });

  it('con "Ninguna" esconde lugar y fecha', async () => {
    update.mockResolvedValue(card());
    renderPage(
      [],
      [
        enrollment({
          fieldsToUpdate: [
            'occupationStatus',
            'studyPlace',
            'studySince',
            'workPlace',
            'workSince',
          ],
        }),
      ],
    );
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
    renderPage([], [enrollment()]);
    fireEvent.click(screen.getByRole('button', { name: /Completar mis datos/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar y confirmar' }));
    expect(await screen.findByText('El teléfono no es válido.')).toBeDefined();
    expect(screen.getByRole('dialog')).toBeDefined();
  });

  it('separa las disponibles de las inscritas y cuenta cada una', () => {
    renderPage(
      [card(), card({ id: 'c2', title: 'Ya inscrita', enrollmentStatus: 'ENROLLED' })],
      [enrollment({ id: 'c2', title: 'Ya inscrita' })],
    );
    expect(screen.getByRole('tab', { name: 'Disponibles (1)' })).toBeDefined();
    expect(screen.queryByText('Ya inscrita')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Mis inscripciones (1)' }));
    expect(screen.getByText('Ya inscrita')).toBeDefined();
  });

  it('dice en qué etapa va y cómo quedó cada inscripción', () => {
    renderPage(
      [],
      [
        enrollment({ title: 'Becas', enrollmentStatus: 'UPDATED', stages: buildStages(1) }),
        enrollment({ id: 'c2', title: 'Cerrada', status: 'CLOSED', canUpdateData: false }),
      ],
    );
    expect(screen.getByText('Etapa 2 de 3:')).toBeDefined();
    expect(screen.getByText('Actualizaste tus datos el 04/01/2027.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Ver en qué va Becas' }).getAttribute('href')).toBe(
      '/student/campaigns/enrollments/INSTITUTIONAL/c1',
    );
    expect(screen.getByText(/la campaña cerró antes/)).toBeDefined();
    expect(screen.queryByRole('button', { name: /Completar mis datos/ })).toBeNull();
  });

  it('sin campañas ni inscripciones lo explica', () => {
    renderPage([]);
    expect(screen.getByText('Todavía no te has inscrito')).toBeDefined();
    fireEvent.click(screen.getByRole('tab', { name: 'Disponibles (0)' }));
    expect(screen.getByText('Por ahora no tienes campañas nuevas')).toBeDefined();
  });
});
