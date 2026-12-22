import type { CatalogsResponse, StudentDetail } from '@nexoedu/shared';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProfilePage } from './ProfilePage';

const student: StudentDetail = {
  id: 's1',
  documentTypeCode: 'TI',
  documentNumber: '1046559210',
  firstNames: 'Valentina María',
  lastNames: 'Rojas',
  birthDate: '2010-07-22',
  genderCode: '1',
  email: 'valentina@ejemplo.edu.co',
  phone: null,
  address: null,
  localityId: 1,
  neighborhoodId: 2,
  gradeCode: '10',
  groupName: null,
  status: 'ALUMNI',
  readyToGraduate: false,
  graduatedAt: null,
  dataUpdatedAt: null,
  freshness: 'RED',
  occupationStatus: null,
  occupationPlace: null,
  occupationSince: null,
};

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
}));
vi.mock('@/lib/auth/session', () => ({
  useSession: () => ({ user: { tenantName: 'Colegio Distrital El Prado' } }),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

describe('ProfilePage', () => {
  afterEach(cleanup);

  it('saluda por el primer nombre y muestra el colegio de la sesión, también a un egresado', () => {
    render(<ProfilePage />);

    expect(
      screen.getByText('Hola, Valentina. Estos son los datos que tu colegio tiene de ti.'),
    ).toBeTruthy();
    expect(screen.getByText('Colegio Distrital El Prado')).toBeTruthy();
    expect(screen.getByText('Egresado')).toBeTruthy();
    expect(screen.getByText(/Tus datos nunca se han actualizado\./)).toBeTruthy();
  });
});
