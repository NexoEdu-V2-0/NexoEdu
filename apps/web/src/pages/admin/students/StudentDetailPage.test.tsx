import type {
  CatalogsResponse,
  ChangeHistoryItem,
  PageResult,
  StudentDetail,
} from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StudentDetailPage } from './StudentDetailPage';

const student: StudentDetail = {
  id: 's1',
  documentTypeCode: 'TI',
  documentNumber: '1043567890',
  firstNames: 'Daniela',
  lastNames: 'Ariza',
  birthDate: '2009-03-14',
  genderCode: '1',
  email: 'daniela@ejemplo.edu.co',
  phone: null,
  address: null,
  localityId: 1,
  neighborhoodId: 2,
  gradeCode: '11',
  groupName: 'A',
  status: 'ACTIVE',
  readyToGraduate: true,
  graduatedAt: null,
  withdrawnAt: null,
  dataUpdatedAt: null,
  freshness: 'RED',
  occupationStatus: null,
  occupationPlace: null,
  occupationSince: null,
};

const catalogs: CatalogsResponse = {
  documentTypes: [{ code: 'TI', name: 'Tarjeta de identidad' }],
  genders: [{ code: '1', name: 'Femenino' }],
  grades: [
    { code: '10', name: '10°' },
    { code: '11', name: '11°' },
  ],
  localities: [{ id: 1, code: 'R', name: 'Riomar' }],
  neighborhoods: [{ id: 2, localityId: 1, code: 'P', name: 'El Prado' }],
};

const mutateAsync = vi.fn();
const useStudentHistory = vi.fn<(id: string, query: unknown) => unknown>();
vi.mock('@/features/catalogs/api', () => ({
  useCatalogs: () => ({ data: catalogs, isPending: false, isError: false, error: null }),
}));
vi.mock('@/features/students/api', () => ({
  useStudent: () => ({ data: student, isPending: false, isError: false, error: null }),
  useStudentHistory: (id: string, query: unknown) => useStudentHistory(id, query),
  useUpdateStudent: () => ({ mutateAsync, isPending: false }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function historyPage(items: ChangeHistoryItem[], total = items.length) {
  const data: PageResult<ChangeHistoryItem> = { items, total, page: 1, pageSize: 20 };
  return { data, isPending: false, isError: false, error: null };
}

function renderPage(url = '/admin/students/s1') {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/admin/students/:id" element={<StudentDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('StudentDetailPage', () => {
  afterEach(() => {
    cleanup();
    mutateAsync.mockReset();
    useStudentHistory.mockReset();
  });

  it('muestra los códigos con su nombre del catálogo', () => {
    renderPage();

    expect(screen.getByText('Tarjeta de identidad')).toBeTruthy();
    expect(screen.getByText('El Prado')).toBeTruthy();
    expect(screen.getByText('Nunca se han actualizado.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('al bajar de 11 manda también readyToGraduate false', async () => {
    mutateAsync.mockResolvedValue(student);
    renderPage('/admin/students/s1?edit=1');

    fireEvent.click(screen.getByLabelText(/^Grado/));
    const grade10 = screen.getByRole('option', { name: '10°' });
    fireEvent.pointerDown(grade10);
    fireEvent.click(grade10);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({ gradeCode: '10', readyToGraduate: false }),
    );
  });

  it('la pestaña Historial muestra cada cambio con su autor y origen', () => {
    useStudentHistory.mockReturnValue(
      historyPage(
        [
          {
            id: 'h1',
            field: 'gradeCode',
            oldValue: '10',
            newValue: '11',
            source: 'IMPORT',
            changedAt: '2026-12-17T21:20:00.000Z',
            changedBy: { id: 'u1', displayName: null, email: 'rectoria@ejemplo.edu.co' },
          },
          {
            id: 'h2',
            field: 'phone',
            oldValue: null,
            newValue: '300 555 0142',
            source: 'STUDENT_CAMPAIGN',
            changedAt: '2026-12-16T13:05:00.000Z',
            changedBy: { id: 'u2', displayName: 'Daniela Ariza', email: 'daniela@ejemplo.edu.co' },
          },
        ],
        27,
      ),
    );
    renderPage();
    expect(useStudentHistory).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('tab', { name: 'Historial' }));

    expect(useStudentHistory).toHaveBeenCalledWith('s1', { page: 1, pageSize: 20 });
    const table = within(screen.getByRole('table'));
    const grade = within(table.getByRole('row', { name: /Grado/ }));
    expect(grade.getByText('10°')).toBeTruthy();
    expect(grade.getByText('11°')).toBeTruthy();
    expect(grade.getByText('rectoria@ejemplo.edu.co')).toBeTruthy();
    expect(grade.getByText('Carga masiva')).toBeTruthy();
    const phone = within(table.getByRole('row', { name: /Teléfono/ }));
    expect(phone.getByText('—')).toBeTruthy();
    expect(phone.getByText('Estudiante')).toBeTruthy();
    expect(screen.getByText('27 cambios')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    expect(useStudentHistory).toHaveBeenLastCalledWith('s1', { page: 2, pageSize: 20 });
  });

  it('sin cambios muestra el estado vacío, también al abrir el enlace directo', () => {
    useStudentHistory.mockReturnValue(historyPage([]));
    renderPage('/admin/students/s1?tab=historial');

    expect(screen.getByText('Aún no hay cambios')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
