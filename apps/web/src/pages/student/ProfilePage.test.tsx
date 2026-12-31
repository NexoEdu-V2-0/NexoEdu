import type { CatalogsResponse, StudentDetail } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { ProfilePage } from './ProfilePage';

const alumni: StudentDetail = {
  id: 's1',
  documentTypeCode: 'TI',
  documentNumber: '1046559210',
  firstNames: 'Valentina María',
  lastNames: 'Rojas',
  birthDate: '2010-07-22',
  genderCode: '1',
  email: 'valentina@ejemplo.edu.co',
  pendingActivation: false,
  phone: null,
  address: null,
  localityId: 1,
  neighborhoodId: 2,
  gradeCode: '10',
  groupName: null,
  status: 'ALUMNI',
  readyToGraduate: false,
  graduatedAt: null,
  withdrawnAt: null,
  dataUpdatedAt: null,
  freshness: 'RED',
  occupationStatus: null,
  occupationPlace: null,
  studyPlace: null,
  studySince: null,
  workPlace: null,
  workSince: null,
  occupationSince: null,
};

let student = alumni;
const saveOccupation = vi.fn();

const catalogs: CatalogsResponse = {
  documentTypes: [],
  genders: [],
  grades: [{ code: '10', name: '10°' }],
  localities: [],
  neighborhoods: [],
};

vi.mock('@/features/catalogs/api', () => ({
  useCatalogs: () => ({ data: catalogs, isPending: false, isError: false, error: null }),
}));
vi.mock('@/features/students/api', () => ({
  useMyStudent: () => ({ data: student, isPending: false, isError: false, error: null }),
  useUpdateOccupation: () => ({ mutateAsync: saveOccupation, isPending: false }),
}));
vi.mock('@/lib/auth/session', () => ({
  useSession: () => ({ user: { tenantName: 'Colegio Distrital El Prado' } }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe('ProfilePage', () => {
  afterEach(() => {
    cleanup();
    student = alumni;
    saveOccupation.mockReset();
  });

  it('saluda por el primer nombre y muestra la institución de la sesión, también a un egresado', () => {
    render(<ProfilePage />);

    expect(
      screen.getByText('Hola, Valentina. Estos son los datos que tu institución tiene de ti.'),
    ).toBeTruthy();
    expect(screen.getByText('Colegio Distrital El Prado')).toBeTruthy();
    expect(screen.getByText('Egresado')).toBeTruthy();
    expect(screen.getByText(/Tus datos nunca se han actualizado\./)).toBeTruthy();
  });

  it('solo el egresado ve "Mi ocupación"', () => {
    student = { ...alumni, status: 'ACTIVE' };
    render(<ProfilePage />);

    expect(screen.queryByText('Mi ocupación')).toBeNull();
  });

  it('precarga la ocupación y con "Ninguna" borra lugar y fecha', async () => {
    student = {
      ...alumni,
      occupationStatus: 'BOTH',
      studyPlace: 'Uninorte',
      studySince: '2025-02-01',
      workPlace: 'Almacenes Éxito',
      workSince: '2026-03-01',
    };
    saveOccupation.mockResolvedValue({ ...alumni, occupationStatus: 'NEITHER' });
    render(<ProfilePage />);

    expect(screen.getByLabelText<HTMLInputElement>('Estudio y trabajo').checked).toBe(true);
    expect(screen.getByLabelText<HTMLInputElement>(/^Dónde estudias/).value).toBe('Uninorte');
    expect(screen.getByLabelText<HTMLInputElement>(/^Dónde trabajas/).value).toBe(
      'Almacenes Éxito',
    );
    expect(screen.getByText('15/150 caracteres')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Ninguna'));
    expect(screen.queryByLabelText(/^Desde cuándo/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar ocupación' }));

    await waitFor(() =>
      expect(saveOccupation).toHaveBeenCalledWith({
        status: 'NEITHER',
        studyPlace: null,
        studySince: null,
        workPlace: null,
        workSince: null,
      }),
    );
    // La respuesta no trae una fecha de actualización nueva: se confirma sin vigencia.
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('¡Listo, Valentina!');
    expect(dialog.querySelector('[aria-label^="Vigencia"]')).toBeNull();
  });

  it('sin elegir opción avisa y no envía', async () => {
    render(<ProfilePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar ocupación' }));

    expect(await screen.findByText('Elige una opción.')).toBeTruthy();
    expect(screen.getByText('No se pudo guardar.')).toBeTruthy();
    expect(saveOccupation).not.toHaveBeenCalled();
  });

  it('muestra en su campo el error que devuelve la API', async () => {
    saveOccupation.mockRejectedValue(
      new ApiError(400, {
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: 'Revisa los datos.',
        correlationId: 'c',
        details: [{ field: 'studySince', message: 'La fecha no es válida.' }],
      }),
    );
    render(<ProfilePage />);
    fireEvent.click(screen.getByLabelText('Estudio'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar ocupación' }));

    expect(await screen.findByText('La fecha no es válida.')).toBeTruthy();
  });
});
