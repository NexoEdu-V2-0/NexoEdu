import type { CampaignFollowUp, SchoolDistrictCampaign } from '@nexoedu/shared';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { CampaignsPage } from './CampaignsPage';
import { SchoolDistrictCampaignPage } from './SchoolDistrictCampaignPage';

const campaign: SchoolDistrictCampaign = {
  id: 'd1',
  title: 'Actualización distrital',
  description: 'Confirma tu teléfono.',
  category: 'DATA_UPDATE',
  stages: [],
  startsAt: '2026-12-12T05:00:00.000Z',
  endsAt: '2099-02-01T04:59:59.000Z',
  status: 'ACTIVE',
  imageUrl: null,
  eligible: 120,
  updated: 45,
};

const followUp: CampaignFollowUp = {
  eligible: 120,
  enrolled: 5,
  updated: 45,
  missing: 75,
  percentUpdated: 37.5,
  students: {
    items: [
      {
        studentId: 's1',
        firstNames: 'Ana',
        lastNames: 'Pérez',
        gradeCode: '9',
        groupName: null,
        schoolName: null,
        enrollmentStatus: null,
        enrolledAt: null,
        enrollmentUpdatedAt: null,
      },
    ],
    total: 1,
    page: 1,
    pageSize: 20,
  },
};

const useSchoolDistrictCampaign = vi.fn<() => unknown>(() => ({
  data: campaign,
  isPending: false,
  isError: false,
}));

vi.mock('@/features/campaigns/api', () => ({
  useCampaigns: () => ({ data: [], isPending: false, isError: false }),
  useSchoolDistrictCampaigns: () => ({
    data: { items: [campaign], total: 1, page: 1, pageSize: 4 },
    isPending: false,
    isError: false,
  }),
  useSchoolDistrictCampaign: () => useSchoolDistrictCampaign(),
  useSchoolDistrictFollowUp: () => ({ data: followUp, isError: false }),
  downloadFollowUpXlsx: vi.fn(),
}));
vi.mock('@/features/catalogs/api', () => ({
  useCatalogs: () => ({ data: { grades: [], localities: [] } }),
}));

function renderAt(url: string) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/admin/campaigns" element={<CampaignsPage />} />
        <Route path="/admin/campaigns/district/:id" element={<SchoolDistrictCampaignPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Distritales del colegio', () => {
  afterEach(cleanup);

  it('la pestaña muestra la tarjeta con el avance de sus estudiantes y sin alta', () => {
    renderAt('/admin/campaigns?tab=distritales');
    expect(screen.getByText('Distrital · Alcaldía')).toBeDefined();
    expect(screen.getByText('45 de 120 de tus estudiantes ya participaron')).toBeDefined();
    expect(
      screen
        .getByRole('link', { name: 'Ver estudiantes de Actualización distrital' })
        .getAttribute('href'),
    ).toBe('/admin/campaigns/district/d1');
    expect(screen.queryByRole('link', { name: 'Nueva campaña' })).toBeNull();
  });

  it('un enlace mal escrito dice que no existe y deja volver', () => {
    useSchoolDistrictCampaign.mockReturnValueOnce({
      isPending: false,
      isError: true,
      error: new ApiError(400, {
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: 'x',
        correlationId: 'c-1',
      }),
    });
    renderAt('/admin/campaigns/district/no-es-un-id');
    expect(screen.getByText('No encontramos esta campaña')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Campañas' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('abre en Mi colegio, con su botón de alta', () => {
    renderAt('/admin/campaigns');
    expect(screen.getByRole('link', { name: 'Nueva campaña' })).toBeDefined();
    expect(screen.queryByText('Actualización distrital')).toBeNull();
  });

  it('el detalle lista a los estudiantes y no deja editar ni exportar', () => {
    renderAt('/admin/campaigns/district/d1');
    expect(screen.getAllByText('Pérez, Ana').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Exportar/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Editar/ })).toBeNull();
    expect(screen.queryByText('Colegio')).toBeNull();
  });
});
