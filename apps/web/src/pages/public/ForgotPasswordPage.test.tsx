import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ForgotPasswordPage } from './ForgotPasswordPage';

const MESSAGE = 'Si el correo corresponde a una cuenta activa, recibirás un enlace.';

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

function mockApi(respond: () => Response) {
  const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(respond()));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/forgot-password']}>
        <Routes>
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/login" element={<p>Pantalla de login</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function submit(email: string) {
  fireEvent.change(screen.getByLabelText('Correo'), { target: { value: email } });
  fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }));
}

describe('ForgotPasswordPage', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('valida el correo antes de enviar', async () => {
    const fetchMock = mockApi(() => json(202, { message: MESSAGE }));
    renderPage();
    submit('ana@');

    expect(await screen.findByText('Escribe un correo válido.')).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('manda el correo normalizado y muestra el mensaje de la API', async () => {
    const fetchMock = mockApi(() => json(202, { message: MESSAGE }));
    renderPage();
    submit('Ana@Demo.edu.co');

    expect(await screen.findByText(MESSAGE)).toBeDefined();
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/auth/forgot-password');
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe('{"email":"ana@demo.edu.co"}');
  });

  it('deja pedir el enlace otra vez y volver con el correo ya escrito', async () => {
    const fetchMock = mockApi(() => json(202, { message: MESSAGE }));
    renderPage();
    submit('ana@demo.edu.co');

    fireEvent.click(await screen.findByRole('button', { name: '¿No te llegó? Enviar otra vez' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(screen.getByLabelText<HTMLInputElement>('Correo').value).toBe('ana@demo.edu.co');
  });

  it('avisa si se pidieron demasiados enlaces', async () => {
    mockApi(() =>
      json(429, {
        statusCode: 429,
        code: 'RATE_LIMITED',
        message: 'Demasiados intentos. Espera un momento.',
        correlationId: 'c-1',
      }),
    );
    renderPage();
    submit('ana@demo.edu.co');

    expect((await screen.findByRole('alert')).textContent).toContain('Demasiados intentos.');
  });
});
