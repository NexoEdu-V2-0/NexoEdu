import type { CampaignDetail, CampaignOrigin } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { toast } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCampaign } from '@/features/campaigns/testing';
import { ApiError } from '@/lib/api/client';
import { DistrictCampaignFormPage } from '@/pages/superadmin/campaigns/DistrictCampaignFormPage';
import { CampaignFormPage } from './CampaignFormPage';

const useCampaign = vi.fn<(origin: CampaignOrigin, id: string) => unknown>();
const create = vi.fn();
const update = vi.fn();
const upload = vi.fn();
const saveDocument = vi.fn();
vi.mock('@/features/campaigns/api', () => ({
  useCampaign: (origin: CampaignOrigin, id: string) => useCampaign(origin, id),
  useCreateCampaign: () => ({ mutateAsync: create }),
  useUpdateCampaign: () => ({ mutateAsync: update }),
  useUploadCampaignImage: () => ({ mutateAsync: upload }),
  useSaveCampaignDocument: () => ({ mutateAsync: saveDocument }),
  useScopeTenants: () => ({ data: [], isPending: false, isError: false }),
}));
vi.mock('@/features/catalogs/api', () => ({
  useCatalogs: () => ({
    data: {
      genders: [{ code: 'F', name: 'Femenino' }],
      grades: [
        { code: '10', name: '10°' },
        { code: '11', name: '11°' },
      ],
      localities: [{ id: 1, code: 'RIO', name: 'Riomar' }],
      neighborhoods: [],
    },
  }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

function renderAt(path: string, page: ReactElement, campaign?: CampaignDetail) {
  useCampaign.mockReturnValue({ data: campaign, error: null });
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/c/new" element={page} />
        <Route path="/c/:id/edit" element={page} />
        <Route path="*" element={<p>Otra página</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

function fill(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function fillRequired() {
  fill(/^Título/, 'Actualiza tus datos');
  fill(/^Descripción/, 'Confirma tus datos.');
  fill(/^Fecha de inicio/, '2098-01-10');
  fill(/^Fecha de cierre/, '2098-02-10');
}

describe('CampaignFormPage', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  function renderEditFailed(error: Error) {
    useCampaign.mockReturnValue({ data: undefined, isError: true, error, refetch: vi.fn() });
    render(
      <MemoryRouter initialEntries={['/c/abc/edit']}>
        <Routes>
          <Route path="/c/:id/edit" element={<CampaignFormPage />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it.each([404, 400])('al editar, con un %i dice que no existe y lleva a la lista', (status) => {
    renderEditFailed(
      new ApiError(status, {
        statusCode: status,
        code: 'NOT_FOUND',
        message: 'x',
        correlationId: 'c',
      }),
    );
    expect(screen.getByText('No encontramos esta campaña')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Campañas' })).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Volver a la campaña' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('al editar, si falla la red deja reintentar', () => {
    renderEditFailed(new TypeError('Failed to fetch'));
    expect(screen.getByText('No pudimos abrir el formulario')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeDefined();
  });

  it('no envía si faltan datos y lo dice en cada campo', async () => {
    renderAt('/c/new', <CampaignFormPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Publicar campaña' }));
    expect(await screen.findByText('Escribe un título para la campaña.')).toBeDefined();
    expect(screen.getByText('Elige la fecha de cierre.')).toBeDefined();
    expect(create).not.toHaveBeenCalled();
  });

  it('publica con los criterios elegidos y va al detalle', async () => {
    create.mockResolvedValue(buildCampaign({ id: 'nueva' }));
    renderAt('/c/new', <CampaignFormPage />);
    fillRequired();
    fireEvent.click(screen.getByRole('button', { name: '11°' }));
    fireEvent.click(screen.getByRole('button', { name: 'Publicar campaña' }));
    expect(await screen.findByText('Otra página')).toBeDefined();
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      status: 'ACTIVE',
      criteria: { grades: ['11'] },
      fieldsToUpdate: ['email', 'phone', 'address'],
    });
  });

  it('selecciona y quita todos los grados de una vez', async () => {
    create.mockResolvedValue(buildCampaign({ id: 'nueva' }));
    renderAt('/c/new', <CampaignFormPage />);
    fillRequired();
    // Con uno ya marcado, el atajo completa los que faltan sin repetirlo.
    fireEvent.click(screen.getByRole('button', { name: '11°' }));
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar todos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quitar todos' }));
    expect(screen.getByRole('button', { name: '11°' }).getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar todos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Publicar campaña' }));
    expect(await screen.findByText('Otra página')).toBeDefined();
    expect(create.mock.calls[0]?.[0]).toMatchObject({ criteria: { grades: ['10', '11'] } });
  });

  it('guarda el borrador y muestra junto al campo el error de la API', async () => {
    create.mockRejectedValue(
      new ApiError(400, {
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: 'Hay datos inválidos.',
        correlationId: 'x',
        details: [{ field: 'startsAt', message: 'El inicio no puede quedar en el pasado.' }],
      }),
    );
    renderAt('/c/new', <CampaignFormPage />);
    fillRequired();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }));
    expect(await screen.findByText('El inicio no puede quedar en el pasado.')).toBeDefined();
    expect(create.mock.calls[0]?.[0]).toMatchObject({ status: 'DRAFT' });
  });

  it('sube la portada después de crear, y si falla no crea la campaña otra vez', async () => {
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: vi.fn() }),
    );
    create.mockResolvedValue(buildCampaign({ id: 'nueva' }));
    upload.mockRejectedValue(new Error('red'));
    renderAt('/c/new', <CampaignFormPage />);
    fillRequired();
    const input = screen.getByLabelText('Imagen de la tarjeta', { selector: 'input' });
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'a.gif', { type: 'image/gif' })] },
    });
    expect(screen.getByText('La imagen debe ser JPG, PNG o WebP.')).toBeDefined();

    const file = new File(['x'], 'portada.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar campaña' }));
    expect(await screen.findByText('Otra página')).toBeDefined();
    expect(upload).toHaveBeenCalledWith({ id: 'nueva', file });
    expect(create).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('si ya empezó bloquea inicio y criterios, y manda solo lo que cambió', async () => {
    update.mockResolvedValue(undefined);
    renderAt(
      '/c/c1/edit',
      <CampaignFormPage />,
      buildCampaign({ startsAt: '2020-01-10T05:00:00.000Z', endsAt: '2098-02-01T04:59:59.000Z' }),
    );
    expect(screen.getByText('Esta campaña ya empezó.')).toBeDefined();
    expect(screen.getByRole('button', { name: '11°' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByLabelText(/^Fecha de inicio/).hasAttribute('readonly')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Guardar borrador' })).toBeNull();
    fill(/^Título/, 'Otro título');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(update).toHaveBeenCalledWith([{ title: 'Otro título' }]));
  });

  it('en Graduados solo deja editar los textos', () => {
    renderAt(
      '/c/g/edit',
      <CampaignFormPage />,
      buildCampaign({ isSystemCampaign: true, endsAt: null }),
    );
    expect(screen.getByLabelText(/^Título/)).toBeDefined();
    expect(screen.queryByLabelText(/^Fecha de cierre/)).toBeNull();
    expect(screen.queryByText('Datos que debe actualizar')).toBeNull();
  });

  it('la distrital exige localidades si el alcance es por localidad', async () => {
    renderAt('/c/new', <DistrictCampaignFormPage />);
    fillRequired();
    fireEvent.click(screen.getByRole('radio', { name: /Por localidad de la institución/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Publicar campaña' }));
    expect(await screen.findByText('Selecciona al menos una localidad.')).toBeDefined();
    expect(create).not.toHaveBeenCalled();
  });

  it('crea la campaña y después guarda su documento', async () => {
    create.mockResolvedValue(buildCampaign({ id: 'nueva' }));
    renderAt('/c/new', <CampaignFormPage />);
    fillRequired();
    fireEvent.click(screen.getByLabelText('Agregar un documento'));
    const file = new File(['%PDF-'], 'Permiso.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Documento en PDF'), { target: { files: [file] } });
    fireEvent.click(screen.getByLabelText('Teléfono'));
    fireEvent.click(screen.getByRole('button', { name: 'Publicar campaña' }));
    await waitFor(() => expect(saveDocument).toHaveBeenCalledOnce());
    expect(saveDocument.mock.calls[0]![0]).toMatchObject({
      id: 'nueva',
      document: { name: 'Permiso', mustReturn: true, file },
    });
  });
});
