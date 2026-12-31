import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MySchool } from '@/features/school/types';
import { MySchoolPage } from './MySchoolPage';

const school: MySchool = {
  name: 'Colegio de Prueba',
  daneCode: '080001000001',
  status: 'ACTIVE',
  neighborhood: { id: 1, name: 'El Prado' },
  locality: { id: 1, name: 'Norte - Centro Histórico' },
  createdAt: '2026-12-10T12:00:00.000Z',
  principalName: null,
  address: 'Cra 1 # 2-3',
  phone: null,
  email: null,
  website: 'https://prueba.test',
};

const state = vi.hoisted(() => ({
  school: null as unknown,
  logoUrl: null as string | null,
  readOnly: false,
  upload: vi.fn(),
  update: vi.fn(),
}));
vi.mock('@/lib/support/use-support-mode', () => ({
  useViewedUser: () => ({ tenantId: 't-1', tenantName: 'Colegio de Prueba' }),
  useReadOnly: () => state.readOnly,
}));
vi.mock('@/features/school/api', () => ({
  useMySchool: () => ({ isPending: false, isError: false, data: state.school }),
  useSchoolLogo: () => ({ isPending: false, isError: false, data: { logoUrl: state.logoUrl } }),
  useUploadSchoolLogo: () => ({ isPending: false, mutate: state.upload }),
  useUpdateSchoolContact: () => ({ isPending: false, mutateAsync: state.update }),
}));

const renderPage = () =>
  render(
    <MemoryRouter>
      <MySchoolPage />
    </MemoryRouter>,
  );
const choose = (type: string) =>
  fireEvent.change(screen.getByLabelText('Archivo del logo'), {
    target: { files: [new File(['x'], 'logo.png', { type })] },
  });

describe('MySchoolPage', () => {
  afterEach(() => {
    cleanup();
    state.school = null;
    state.logoUrl = null;
    state.readOnly = false;
    state.upload.mockClear();
    vi.unstubAllGlobals();
  });

  it('muestra contacto, datos oficiales y el aviso de datos faltantes', () => {
    state.school = school;
    renderPage();

    expect(screen.getByText('Cra 1 # 2-3')).toBeDefined();
    expect(screen.getAllByText('Sin registrar')).toHaveLength(3);
    expect(screen.getByText('080001000001')).toBeDefined();
    expect(screen.getByText(/Completa los datos de contacto/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Editar' })).toBeDefined();
  });

  it('mientras la API no dé los datos, deja el logo y lo explica', () => {
    renderPage();

    expect(screen.getByText(/todavía no se pueden ver aquí/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Subir logo' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull();
  });

  it('en modo soporte no hay botones que escriban', () => {
    state.school = school;
    state.readOnly = true;
    renderPage();

    expect(screen.queryByRole('button', { name: /logo|Editar/ })).toBeNull();
  });

  it('muestra la vista previa y solo sube el logo al guardar', () => {
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: () => 'blob:logo', revokeObjectURL: vi.fn() }),
    );
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Subir logo' }));

    choose('image/png');
    expect(screen.getByText('Así se verá')).toBeDefined();
    expect(state.upload).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Guardar logo' }));
    expect(state.upload).toHaveBeenCalledTimes(1);
  });

  it('avisa si el archivo no sirve y no deja guardarlo', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Subir logo' }));

    choose('image/gif');

    expect(screen.getByRole('alert').textContent).toContain('JPG, PNG o WebP');
    expect(screen.queryByRole('button', { name: 'Guardar logo' })).toBeNull();
  });
});
