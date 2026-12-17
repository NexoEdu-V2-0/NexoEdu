import type { ListStudentsQuery, PageResult, StudentListItem } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StudentsPage } from './StudentsPage';

const useStudents = vi.fn<(params: ListStudentsQuery) => unknown>();
const mutate = vi.fn();
vi.mock('@/features/students/api', () => ({
  useStudents: (params: ListStudentsQuery) => useStudents(params),
  useResendInvitation: () => ({ mutate, isPending: false }),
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

function page(items: StudentListItem[], total = items.length): unknown {
  const data: PageResult<StudentListItem> = { items, total, page: 1, pageSize: 20 };
  return { isPending: false, isError: false, error: null, data, refetch: vi.fn() };
}

function renderPage(url = '/admin/students') {
  render(
    <MemoryRouter initialEntries={[url]}>
      <StudentsPage />
    </MemoryRouter>,
  );
}

describe('StudentsPage', () => {
  afterEach(() => {
    cleanup();
    useStudents.mockReset();
    mutate.mockReset();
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
    const buttons = screen.getAllByRole('button', { name: 'Reenviar invitación' });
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
});
