import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MenuStudentCard } from './MenuStudentCard';

// Datos ficticios en vez de la API.
const student = vi.hoisted(() => ({
  data: {
    status: 'ACTIVE',
    gradeCode: '11',
    groupName: 'A' as string | null,
    freshness: 'RED',
    dataUpdatedAt: null as string | null,
  },
}));
vi.mock('@/features/students/api', () => ({ useMyStudent: () => ({ data: student.data }) }));
vi.mock('@/features/catalogs/api', () => ({
  useCatalogs: () => ({ data: { grades: [{ code: '11', name: 'Undécimo' }] } }),
}));

function renderCard(collapsed = false) {
  render(
    <MemoryRouter>
      <MenuStudentCard collapsed={collapsed} />
    </MemoryRouter>,
  );
  return screen.getByRole('link');
}

describe('MenuStudentCard', () => {
  afterEach(() => {
    cleanup();
    student.data = { ...student.data, status: 'ACTIVE', groupName: 'A' };
  });

  it('muestra grado, grupo y el estado de los datos, y lleva a "Mi perfil"', () => {
    const card = renderCard();
    expect(card.textContent).toBe('Undécimo · Grupo ADesactualizado · nunca');
    expect(card.getAttribute('href')).toBe('/student/profile');
  });

  it('sin grupo muestra solo el grado, y al egresado le dice "Egresado"', () => {
    student.data.groupName = null;
    expect(renderCard().textContent).toContain('UndécimoDesactualizado');
    cleanup();
    student.data.status = 'ALUMNI';
    expect(renderCard().textContent).toContain('Egresado');
  });

  it('contraído nombra el estado, que no puede depender solo del color', () => {
    expect(renderCard(true).getAttribute('aria-label')).toContain('Tus datos: Desactualizado');
  });
});
