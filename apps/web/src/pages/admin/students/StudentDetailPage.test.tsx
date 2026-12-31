import type {
  CatalogsResponse,
  ChangeHistoryItem,
  PageResult,
  StudentDetail,
} from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { toast } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { StudentDetailPage } from './StudentDetailPage';

let withdrawnAt: string | null = null;
let pendingActivation = false;
const student: StudentDetail = {
  id: 's1',
  documentTypeCode: 'TI',
  documentNumber: '1043567890',
  firstNames: 'Daniela',
  lastNames: 'Ariza',
  birthDate: '2009-03-14',
  genderCode: '1',
  email: 'daniela@ejemplo.edu.co',
  pendingActivation: false,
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
  studyPlace: null,
  studySince: null,
  workPlace: null,
  workSince: null,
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
const updatePersonal = vi.fn();
let studentError: Error | null = null;
const useStudentHistory = vi.fn<(id: string, query: unknown) => unknown>();
vi.mock('@/features/catalogs/api', () => ({
  useCatalogs: () => ({ data: catalogs, isPending: false, isError: false, error: null }),
}));
vi.mock('@/features/students/api', () => ({
  useStudent: () => ({
    data: studentError ? undefined : { ...student, withdrawnAt, pendingActivation },
    isPending: false,
    isError: studentError !== null,
    error: studentError,
  }),
  useStudentHistory: (id: string, query: unknown) => useStudentHistory(id, query),
  useUpdateStudent: () => ({ mutateAsync, isPending: false }),
  useUpdatePersonalData: () => ({ mutateAsync: updatePersonal, isPending: false }),
}));
const withdrawAsync = vi.fn();
vi.mock('@/features/exit-requests/api', () => ({
  useWithdrawStudent: () => ({ mutateAsync: withdrawAsync, isPending: false }),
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
    withdrawnAt = null;
    pendingActivation = false;
    updatePersonal.mockReset();
    studentError = null;
    withdrawAsync.mockReset();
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

  // 400 es lo que responde la API cuando el id del enlace está mal escrito.
  it.each([404, 400])('con un %i dice que no existe y deja volver', (status) => {
    studentError = new ApiError(status, {
      statusCode: status,
      code: 'NOT_FOUND',
      message: 'x',
      correlationId: 'c',
    });
    renderPage();
    expect(screen.getByText('No encontramos ese estudiante')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver a estudiantes' })).toBeTruthy();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('retira al estudiante con el trámite y el motivo', async () => {
    withdrawAsync.mockResolvedValue(undefined);
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Retirar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Retirar estudiante' }));
    expect(await screen.findByText('Escribe el motivo.')).toBeTruthy();
    expect(withdrawAsync).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: 'Se muda' } });
    fireEvent.click(screen.getByRole('button', { name: 'Retirar estudiante' }));
    await waitFor(() =>
      expect(withdrawAsync).toHaveBeenCalledWith({ kind: 'TRANSFER', reason: 'Se muda' }),
    );
  });

  it('un retirado queda solo para consulta', () => {
    withdrawnAt = '2026-12-27T15:00:00Z';
    renderPage('/admin/students/s1?edit=1');
    expect(screen.getByText('Retirado')).toBeTruthy();
    expect(screen.getByText('27/12/2026')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Retirar|Editar/ })).toBeNull();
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

  it('corrige los datos personales mandando solo lo que cambió', async () => {
    updatePersonal.mockResolvedValue(student);
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Editar datos personales' }));

    const names = screen.getByLabelText<HTMLInputElement>('Nombres');
    expect(names.value).toBe('Daniela');
    // Cada tarjeta abre solo sus datos.
    expect(screen.queryByLabelText('Correo electrónico')).toBeNull();
    fireEvent.change(names, { target: { value: 'Daniela Sofía' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() =>
      expect(updatePersonal).toHaveBeenCalledWith({ firstNames: 'Daniela Sofía' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it.each([
    ['Editar datos académicos', 'Grado'],
    ['Editar datos personales', 'Nombres'],
    ['Editar contacto', 'Teléfono'],
    ['Editar residencia', 'Barrio'],
  ])('"%s" abre el formulario de su tarjeta', (name, field) => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name }));
    const dialog = within(screen.getByRole('dialog', { name }));
    expect(dialog.getByLabelText(new RegExp(`^${field}`))).toBeTruthy();
  });

  it('con la cuenta activa el correo se ve, pero no se cambia', () => {
    renderPage('/admin/students/s1?edit=contact');
    expect(screen.getByLabelText<HTMLInputElement>('Correo electrónico').readOnly).toBe(true);
  });

  it('con la cuenta sin activar deja corregir el correo', async () => {
    pendingActivation = true;
    updatePersonal.mockResolvedValue(student);
    renderPage('/admin/students/s1?edit=contact');
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'Nuevo@Ejemplo.edu.co' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() =>
      expect(updatePersonal).toHaveBeenCalledWith({ email: 'nuevo@ejemplo.edu.co' }),
    );
  });

  it('un documento repetido sale junto al campo y no borra lo escrito', async () => {
    const message = 'Ya existe un estudiante con ese documento.';
    updatePersonal.mockRejectedValue(
      new ApiError(409, {
        statusCode: 409,
        code: 'STUDENT_DOCUMENT_TAKEN',
        message,
        correlationId: 'c',
        details: [{ field: 'documentNumber', message }],
      }),
    );
    renderPage('/admin/students/s1?edit=personal');
    const input = screen.getByLabelText<HTMLInputElement>('Número de documento');
    fireEvent.change(input, { target: { value: '999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText(message)).toBeTruthy();
    expect(input.value).toBe('999');
    expect(toast.error).not.toHaveBeenCalled();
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
