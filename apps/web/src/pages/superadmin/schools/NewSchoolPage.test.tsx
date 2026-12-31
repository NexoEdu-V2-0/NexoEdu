import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NewSchoolPage } from './NewSchoolPage';

// Simulamos los hooks de datos para probar solo la pantalla, sin API ni red.
const mutateAsync = vi.fn();
vi.mock('@/features/tenants/api', () => ({
  useCreateTenant: () => ({ mutateAsync }),
}));
vi.mock('@/features/catalogs/api', () => ({
  useCatalogs: () => ({
    isPending: false,
    isError: false,
    error: null,
    data: {
      documentTypes: [],
      genders: [],
      grades: [],
      localities: [
        { id: 1, code: 'L1', name: 'Localidad Uno' },
        { id: 2, code: 'L2', name: 'Localidad Dos' },
      ],
      neighborhoods: [
        { id: 10, localityId: 1, code: 'B10', name: 'Barrio Diez' },
        { id: 20, localityId: 2, code: 'B20', name: 'Barrio Veinte' },
      ],
    },
  }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/superadmin/schools/new']}>
      <Routes>
        <Route path="/superadmin/schools/new" element={<NewSchoolPage />} />
        <Route path="/superadmin/schools/:id" element={<p>Detalle de la institución</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function choose(label: string, optionName: string) {
  fireEvent.click(screen.getByLabelText(label));
  const option = screen.getByRole('option', { name: optionName });
  fireEvent.pointerDown(option);
  fireEvent.click(option);
}

describe('NewSchoolPage', () => {
  beforeEach(() => {
    mutateAsync.mockReset();
  });

  // Sin globals de Vitest, Testing Library no limpia sola entre pruebas.
  afterEach(() => {
    cleanup();
  });

  it('muestra los errores en español si se envía vacío', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Registrar institución' }));

    expect(await screen.findByText('Escribe el nombre de la institución.')).toBeDefined();
    expect(screen.getByText('El código DANE debe tener exactamente 12 dígitos.')).toBeDefined();
    expect(screen.getByText('Elige el barrio de la institución.')).toBeDefined();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('solo ofrece los barrios de la localidad elegida', () => {
    renderPage();

    choose('Localidad', 'Localidad Uno');
    fireEvent.click(screen.getByLabelText('Barrio'));

    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).toContain('Barrio Diez');
    expect(options).not.toContain('Barrio Veinte');
  });

  it('envía sin la localidad, avisa y lleva al detalle de la institución', async () => {
    mutateAsync.mockResolvedValue({ id: 'abc-123', status: 'PROVISIONING' });
    renderPage();

    change('Nombre de la institución', 'Colegio Demo A');
    change('Código DANE', '108001000001');
    choose('Localidad', 'Localidad Uno');
    choose('Barrio', 'Barrio Diez');
    change('Correo del administrador', 'Admin@Demo.edu.co');
    fireEvent.click(screen.getByRole('button', { name: 'Registrar institución' }));

    expect(await screen.findByText('Detalle de la institución')).toBeDefined();
    expect(mutateAsync).toHaveBeenCalledWith({
      name: 'Colegio Demo A',
      daneCode: '108001000001',
      neighborhoodId: 10,
      adminEmail: 'admin@demo.edu.co',
    });
    expect(toast.success).toHaveBeenCalledWith('Institución registrada; preparando su espacio…');
  });

  it('muestra el error de la API y se queda en el formulario', async () => {
    mutateAsync.mockRejectedValue(new Error('falló'));
    renderPage();

    change('Nombre de la institución', 'Colegio Demo A');
    change('Código DANE', '108001000001');
    choose('Localidad', 'Localidad Uno');
    choose('Barrio', 'Barrio Diez');
    change('Correo del administrador', 'admin@demo.edu.co');
    fireEvent.click(screen.getByRole('button', { name: 'Registrar institución' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Registrar institución' })).toBeDefined();
  });
});
