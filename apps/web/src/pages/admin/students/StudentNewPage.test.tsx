import type { CatalogsResponse } from '@nexoedu/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { StudentNewPage } from './StudentNewPage';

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
vi.mock('@/features/students/api', () => ({ useCreateStudent: () => ({ mutateAsync }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function type(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function choose(label: RegExp, optionName: string) {
  fireEvent.click(screen.getByLabelText(label));
  const option = screen.getByRole('option', { name: optionName });
  fireEvent.pointerDown(option);
  fireEvent.click(option);
}

function fillForm() {
  choose(/^Tipo de documento/, 'Tarjeta de identidad');
  type(/^Número de documento/, '1043567890');
  type(/^Nombres/, 'Daniela');
  type(/^Apellidos/, 'Ariza');
  type(/^Fecha de nacimiento/, '2012-03-14');
  choose(/^Género/, 'Femenino');
  type(/^Correo/, 'daniela@ejemplo.edu.co');
  choose(/^Localidad/, 'Riomar');
  choose(/^Barrio/, 'El Prado');
  choose(/^Grado/, '11°');
}

describe('StudentNewPage', () => {
  afterEach(() => {
    cleanup();
    mutateAsync.mockReset();
  });

  it('avisa los campos que faltan y no envía', async () => {
    render(<StudentNewPage />, { wrapper: MemoryRouter });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar estudiante' }));

    expect(await screen.findByText('Escribe los nombres.')).toBeTruthy();
    expect(screen.getByText('No se pudo guardar.')).toBeTruthy();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('envía el alta y pone el documento repetido junto a su campo', async () => {
    mutateAsync.mockRejectedValue(
      new ApiError(409, {
        statusCode: 409,
        code: 'STUDENT_DOCUMENT_TAKEN',
        message: 'El documento ya está registrado.',
        correlationId: 'c1',
        details: [{ field: 'documentNumber', message: 'El documento ya está registrado.' }],
      }),
    );
    render(<StudentNewPage />, { wrapper: MemoryRouter });
    fillForm();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar estudiante' }));

    expect(
      await screen.findByText('Ya hay un estudiante con este documento en NexoEdu.'),
    ).toBeTruthy();
    await waitFor(() =>
      expect(mutateAsync.mock.calls[0]?.[0]).toMatchObject({
        localityId: 1,
        neighborhoodId: 2,
        readyToGraduate: false,
      }),
    );
  });
});
