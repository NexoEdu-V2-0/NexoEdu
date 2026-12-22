import type {
  ListStudentsQuery,
  PageResult,
  StudentDetail,
  StudentListItem,
} from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { toast } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StudentsPage } from './StudentsPage';

const useStudents = vi.fn<(params: ListStudentsQuery) => unknown>();
const useStudent = vi.fn<(id: string) => unknown>();
const mutate = vi.fn();
const mutateAsync = vi.fn();
vi.mock('@/features/students/api', () => ({
  useStudents: (params: ListStudentsQuery) => useStudents(params),
  useStudent: (id: string) => useStudent(id),
  useResendInvitation: () => ({ mutate, isPending: false }),
  useUpdateStudent: () => ({ mutateAsync, isPending: false }),
}));
vi.mock('@/features/catalogs/api', () => ({
  useCatalogs: () => ({ data: { grades: [{ code: '11', name: '11°' }] } }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function student(overrides: Partial<StudentListItem> = {}): StudentListItem {
  return {
    id: 's1',
    documentTypeCode: 'TI',
    documentNumber: '1043567890',
    firstNames: 'Daniela',
    lastNames: 'Ariza',
    gradeCode: '11',
    groupName: 'A',
    status: 'ACTIVE',
    dataUpdatedAt: null,
    freshness: 'RED',
    pendingActivation: false,
    ...overrides,
  };
}

function detail(overrides: Partial<StudentDetail> = {}): StudentDetail {
  return {
    id: 's1',
    documentTypeCode: 'TI',
    documentNumber: '1043567890',
    firstNames: 'Daniela',
    lastNames: 'Ariza',
    birthDate: '2010-05-14',
    genderCode: 'F',
    email: 'daniela@example.test',
    phone: null,
    address: null,
    localityId: 1,
    neighborhoodId: 1,
    gradeCode: '11',
    groupName: 'A',
    status: 'ACTIVE',
    readyToGraduate: false,
    graduatedAt: null,
    dataUpdatedAt: null,
    freshness: 'RED',
    occupationStatus: null,
    occupationPlace: null,
    occupationSince: null,
    ...overrides,
  };
}

function page(items: StudentListItem[], total = items.length): unknown {
  const data: PageResult<StudentListItem> = { items, total, page: 1, pageSize: 20 };
  return { isPending: false, isError: false, error: null, data, refetch: vi.fn() };
}

/** Muestra la ruta actual para comprobar que un popup no navega. */
function CurrentPath() {
  const { pathname } = useLocation();
  return <span data-testid="ruta-actual">{pathname}</span>;
}

function renderPage(url = '/admin/students') {
  render(
    <MemoryRouter initialEntries={[url]}>
      <StudentsPage />
      <CurrentPath />
    </MemoryRouter>,
  );
}

describe('StudentsPage', () => {
  afterEach(() => {
    cleanup();
    useStudents.mockReset();
    useStudent.mockReset();
    mutate.mockReset();
    mutateAsync.mockReset();
    vi.mocked(toast.error).mockClear();
  });

  it('agrupa los egresados y solo reenvía a quien no ha activado', () => {
    useStudents.mockReturnValue(
      page(
        [
          student({ pendingActivation: true }),
          student({ id: 's2', firstNames: 'Valeria', lastNames: 'Gómez', status: 'ALUMNI' }),
        ],
        642,
      ),
    );
    renderPage();

    expect(screen.getByText('642 estudiantes')).toBeTruthy();
    // Una vez en la tabla y otra en las tarjetas.
    expect(screen.getAllByText('Egresados')).toHaveLength(2);
    const buttons = screen.getAllByRole('button', { name: /Reenviar invitación a/ });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[0]!);
    expect(mutate.mock.calls[0]?.[0]).toBe('s1');
  });

  it('con filtros sin resultados deja limpiarlos', () => {
    useStudents.mockImplementation((params) => (params.grade ? page([]) : page([student()])));
    renderPage('/admin/students?grade=11');

    expect(screen.getByText('No hay estudiantes con esos filtros')).toBeTruthy();
    useStudents.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(useStudents).toHaveBeenCalledWith({ page: 1, pageSize: 20 });
  });

  it('avisa si no puede cargar el estudiante que se quiere editar', () => {
    useStudents.mockReturnValue(page([student()]));
    // Solo falla cuando ya hay un estudiante elegido, como la consulta real.
    const error = new Error('sin conexión');
    useStudent.mockImplementation((id) => ({ data: undefined, error: id ? error : null }));
    renderPage();

    const edit = screen.getAllByRole('button', { name: 'Editar a Daniela Ariza' })[0]!;
    fireEvent.click(edit);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Editar datos académicos')).toBeNull();

    // El intento quedó cerrado: pulsar de nuevo lo vuelve a intentar.
    fireEvent.click(edit);
    expect(toast.error).toHaveBeenCalledTimes(2);
  });

  it('abre la edición desde la lista sin navegar al detalle', async () => {
    useStudents.mockReturnValue(page([student()]));
    useStudent.mockReturnValue({ data: detail(), isPending: false, isError: false, error: null });
    renderPage();

    fireEvent.click(screen.getAllByRole('button', { name: 'Editar a Daniela Ariza' })[0]!);

    expect(useStudent).toHaveBeenCalledWith('s1');
    expect(await screen.findByText('Editar datos académicos')).toBeTruthy();
    expect(screen.getByTestId('ruta-actual').textContent).toBe('/admin/students');
  });
});
