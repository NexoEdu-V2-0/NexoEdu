import type { CatalogsResponse, StudentDetail } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
vi.mock('@/features/catalogs/api', () => ({
  useCatalogs: () => ({ data: catalogs, isPending: false, isError: false, error: null }),
}));
vi.mock('@/features/students/api', () => ({
  useStudent: () => ({ data: student, isPending: false, isError: false, error: null }),
  useUpdateStudent: () => ({ mutateAsync, isPending: false }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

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
});
