import type { SchoolInfo } from '@nexoedu/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { navItemsByRole } from '@/components/layout/nav-items';
import { StudentSchoolPage } from './StudentSchoolPage';

vi.mock('@/lib/auth/session', () => ({
  useSession: () => ({ user: { tenantId: 't-1' } }),
}));

const school: SchoolInfo = {
  name: 'IED de Prueba',
  principalName: 'Ana María Pérez',
  address: 'Cra 1 # 2-3',
  neighborhood: { id: 1, name: 'El Prado' },
  phone: '605 000 0000',
  email: 'contacto@prueba.test',
  website: 'https://prueba.test',
  logoUrl: null,
};

function renderPage(body: unknown, status = 200) {
  const fetchMock = vi.fn(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );
  vi.stubGlobal('fetch', fetchMock);
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <StudentSchoolPage />
    </QueryClientProvider>,
  );
  return fetchMock;
}

describe('StudentSchoolPage', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('sale en el menú del estudiante', () => {
    expect(navItemsByRole.STUDENT.map((item) => item.href)).toContain('/student/school');
  });

  it('muestra los datos de la institución sin controles de edición', async () => {
    const fetchMock = renderPage(school);

    expect(await screen.findByRole('heading', { name: 'IED de Prueba' })).toBeDefined();
    expect(screen.getByText('Barrio El Prado')).toBeDefined();
    expect(screen.getByText('605 000 0000')).toBeDefined();
    expect(screen.getByText('Ana María Pérez')).toBeDefined();
    expect(screen.getByRole('link', { name: 'https://prueba.test' })).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith('/api/school', expect.anything());
  });

  it('omite los datos que la institución no ha registrado', async () => {
    renderPage({ ...school, principalName: null, phone: null, website: null });

    expect(await screen.findByText('Cra 1 # 2-3')).toBeDefined();
    expect(screen.queryByText('Rector(a)')).toBeNull();
    expect(screen.queryByText('Teléfono')).toBeNull();
    expect(screen.queryByText('Sitio web')).toBeNull();
    expect(screen.queryByText('Sin registrar')).toBeNull();
  });

  it('avisa cuando no hay ningún dato de contacto', async () => {
    renderPage({
      ...school,
      principalName: null,
      address: null,
      phone: null,
      email: null,
      website: null,
    });

    expect(await screen.findByText(/aún no ha registrado/)).toBeDefined();
    expect(screen.queryByText('Datos de contacto')).toBeNull();
  });

  it('muestra un esqueleto mientras carga y deja reintentar si falla', async () => {
    renderPage({ statusCode: 500, code: 'INTERNAL_ERROR', message: 'Error' }, 500);

    expect(screen.getByLabelText('Cargando tu institución')).toBeDefined();
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeDefined();
  });
});
