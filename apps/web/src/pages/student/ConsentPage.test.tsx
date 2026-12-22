import type { LoginResponse, SessionUser } from '@nexoedu/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConsentPage } from './ConsentPage';

const startSession = vi.fn();
let user: SessionUser;
vi.mock('@/lib/auth/session', () => ({
  useSession: () => ({ status: 'authenticated', user, startSession }),
}));

const POLICY_TEXT = 'Política de prueba\n\nSegundo párrafo <b>sin HTML</b>';

function student(mustConsent = true): SessionUser {
  return {
    id: 'u-1',
    email: 'valentina.rojas@ejemplo.edu.co',
    role: 'STUDENT',
    tenantId: 't-1',
    tenantName: 'Colegio Distrital El Prado',
    mustConsent,
    displayName: 'Valentina Rojas',
  };
}

function json(status: number, body: unknown) {
  return Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );
}

// API simulada: política, estado, catálogos, aceptación y refresh.
function mockApi(requiresGuardianConsent: boolean) {
  const refreshed: LoginResponse = { accessToken: 'nuevo', expiresIn: 900, user: student(false) };
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/consents/current-policy'))
      return json(200, {
        version: 'base-2026-12',
        content: POLICY_TEXT,
        publishedAt: '2026-12-10T15:00:00Z',
      });
    if (url.endsWith('/consents/me'))
      return json(200, { mustConsent: true, requiresGuardianConsent });
    if (url.endsWith('/catalogs'))
      return json(200, {
        documentTypes: [{ code: 'CC', name: 'Cédula de ciudadanía' }],
        genders: [],
        grades: [],
        localities: [],
        neighborhoods: [],
      });
    if (url.endsWith('/consents') && init?.method === 'POST')
      return json(201, { mustConsent: false, requiresGuardianConsent });
    if (url.endsWith('/auth/refresh')) return json(200, refreshed);
    return Promise.reject(new Error(`ruta inesperada ${url}`));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function postedBody(fetchMock: ReturnType<typeof mockApi>): unknown {
  const call = fetchMock.mock.calls.find(
    ([url, init]) => String(url).endsWith('/consents') && init?.method === 'POST',
  );
  return call ? JSON.parse(String(call[1]?.body)) : undefined;
}

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/consent']}>
        <Routes>
          <Route path="/consent" element={<ConsentPage />} />
          <Route path="/student/profile" element={<p>Perfil del estudiante</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ConsentPage', () => {
  beforeEach(() => {
    user = student();
    startSession.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('muestra la política como texto plano, sin interpretar HTML', async () => {
    mockApi(false);
    renderPage();

    const viewer = await screen.findByRole('region', { name: 'Texto de la política' });
    expect(viewer.textContent).toBe(POLICY_TEXT);
    expect(viewer.querySelector('b')).toBeNull();
    expect(screen.getByText('Versión base-2026-12')).toBeDefined();
    expect(screen.getByText('Publicada el 10/12/2026')).toBeDefined();
  });

  it('un mayor de edad acepta solo y sigue a su perfil', async () => {
    const fetchMock = mockApi(false);
    renderPage();

    fireEvent.click(
      await screen.findByLabelText(/Leí la política y autorizo el tratamiento de mis datos/),
    );
    expect(screen.queryByText('Datos del acudiente')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar y continuar' }));

    expect(await screen.findByText('Perfil del estudiante')).toBeDefined();
    expect(postedBody(fetchMock)).toEqual({ givenBy: 'STUDENT' });
    expect(startSession).toHaveBeenCalledTimes(1);
  });

  it('no deja seguir sin marcar la casilla', async () => {
    const fetchMock = mockApi(false);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Aceptar y continuar' }));

    expect(await screen.findByText('Debes aceptar la política para continuar.')).toBeDefined();
    expect(postedBody(fetchMock)).toBeUndefined();
  });

  it('un menor necesita los datos del acudiente', async () => {
    const fetchMock = mockApi(true);
    renderPage();

    expect(await screen.findByText('Datos del acudiente')).toBeDefined();
    expect(screen.getByText(/madre, padre o acudiente/)).toBeDefined();
    fireEvent.click(screen.getByLabelText(/Soy el acudiente de Valentina/));
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar y continuar' }));

    expect(await screen.findByText('Escribe el nombre completo del acudiente.')).toBeDefined();
    expect(screen.getByText('Revisa los campos marcados en rojo.')).toBeDefined();
    expect(postedBody(fetchMock)).toBeUndefined();
  });

  it('el acudiente de un menor llena sus datos y acepta', async () => {
    const fetchMock = mockApi(true);
    renderPage();

    await screen.findByText('Datos del acudiente');
    await waitFor(() =>
      expect(screen.getByLabelText(/Tipo de documento/).hasAttribute('disabled')).toBe(false),
    );
    fireEvent.change(screen.getByLabelText(/Nombre completo/), {
      target: { value: 'Marta Rojas' },
    });
    fireEvent.click(screen.getByLabelText(/Tipo de documento/));
    const ccOption = screen.getByRole('option', { name: 'Cédula de ciudadanía' });
    fireEvent.pointerDown(ccOption);
    fireEvent.click(ccOption);
    fireEvent.change(screen.getByLabelText(/Número de documento/), {
      target: { value: '32765432' },
    });
    fireEvent.change(screen.getByLabelText(/Parentesco/), { target: { value: 'Madre' } });
    fireEvent.click(screen.getByLabelText(/Soy el acudiente de Valentina/));
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar y continuar' }));

    expect(await screen.findByText('Perfil del estudiante')).toBeDefined();
    expect(postedBody(fetchMock)).toEqual({
      givenBy: 'GUARDIAN',
      guardian: {
        fullName: 'Marta Rojas',
        documentTypeCode: 'CC',
        documentNumber: '32765432',
        relationship: 'Madre',
      },
    });
  });

  it('si ya aceptó, lo manda a su perfil', () => {
    user = student(false);
    mockApi(false);
    renderPage();

    expect(screen.getByText('Perfil del estudiante')).toBeDefined();
  });
});
