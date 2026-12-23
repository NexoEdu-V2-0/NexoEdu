import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SchoolLogoPage } from './SchoolLogoPage';

const state = vi.hoisted(() => ({ logoUrl: null as string | null, mutate: vi.fn() }));
vi.mock('@/lib/auth/session', () => ({ useSession: () => ({ user: { tenantId: 't-1' } }) }));
vi.mock('@/features/school/api', () => ({
  useSchoolLogo: () => ({ isPending: false, isError: false, data: { logoUrl: state.logoUrl } }),
  useUploadSchoolLogo: () => ({ isPending: false, mutate: state.mutate }),
}));

const renderPage = () =>
  render(
    <MemoryRouter>
      <SchoolLogoPage />
    </MemoryRouter>,
  );
const choose = (type: string) =>
  fireEvent.change(screen.getByLabelText('Archivo del logo'), {
    target: { files: [new File(['x'], 'logo', { type })] },
  });

describe('SchoolLogoPage', () => {
  afterEach(() => {
    cleanup();
    state.logoUrl = null;
    state.mutate.mockClear();
  });

  it('sin logo ofrece subirlo y manda la imagen elegida', () => {
    renderPage();

    expect(screen.getByRole('button', { name: 'Subir logo' })).toBeDefined();
    choose('image/png');

    expect(state.mutate).toHaveBeenCalledTimes(1);
  });

  it('con logo lo muestra y avisa si el archivo no sirve, sin enviarlo', () => {
    state.logoUrl = '/api/files/logos/a/b.webp';
    renderPage();

    expect(screen.getByRole('img', { name: 'Logo actual del colegio' })).toBeDefined();
    choose('image/gif');

    expect(screen.getByRole('alert').textContent).toContain('JPG, PNG o WebP');
    expect(state.mutate).not.toHaveBeenCalled();
  });
});
