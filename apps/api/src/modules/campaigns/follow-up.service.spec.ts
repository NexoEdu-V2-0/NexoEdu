import { NotFoundException } from '@nestjs/common';
import { CampaignOrigin } from '@nexoedu/shared';
import { describe, expect, it, vi } from 'vitest';
import { runWithRequestContext } from '../../common/context/request-context';
import type { EligibilityService } from './eligibility.service';
import type { FollowUpRepository, FollowUpStudentRow } from './follow-up.repository';
import { FollowUpService } from './follow-up.service';

const district = {
  id: 'd1',
  title: 'Distrital',
  description: 'x',
  emailMessage: 'x',
  fieldsToUpdate: ['phone'],
  status: 'ACTIVE' as const,
  startsAt: new Date('2026-12-01T00:00:00Z'),
  endsAt: new Date('2027-01-31T00:00:00Z'),
  scope: 'ALL' as const,
  scopeLocalityIds: [],
  scopeTenantIds: [],
  criteriaGrades: ['11'],
  criteriaStatuses: [],
  criteriaLocalityIds: [],
  criteriaNeighborhoodIds: [],
  criteriaMinAge: null,
  criteriaMaxAge: null,
  criteriaReadyToGraduate: null,
  stages: [],
};

function student(id: string): FollowUpStudentRow {
  return {
    id,
    firstNames: 'Ana',
    lastNames: id,
    gradeCode: '11',
    groupName: null,
    campaignEnrollments: [],
  };
}

/** Dos colegios: A con 3 elegibles (1 actualizó) y B con 2 (1 inscrito). */
function setup() {
  const repository = {
    findInstitutional: vi.fn().mockResolvedValue(null),
    findDistrict: vi.fn().mockResolvedValue(district),
    listScopeSchools: vi.fn().mockResolvedValue([
      { id: 'a', name: 'Colegio A', schemaName: 'tenant_aaaaaaaaaaaa' },
      { id: 'b', name: 'Colegio B', schemaName: 'tenant_bbbbbbbbbbbb' },
    ]),
    countEnrollments: vi
      .fn()
      .mockResolvedValueOnce({ enrolled: 0, updated: 1 })
      .mockResolvedValueOnce({ enrolled: 1, updated: 0 }),
    countStudents: vi.fn().mockResolvedValueOnce(3).mockResolvedValueOnce(2),
    listStudents: vi
      .fn()
      .mockResolvedValueOnce([student('a3')])
      .mockResolvedValueOnce([student('b1')]),
    findSchoolName: vi.fn(),
  };
  const eligibility = {
    countEligible: vi.fn().mockResolvedValueOnce(3).mockResolvedValueOnce(2),
  };
  const service = new FollowUpService(
    repository as unknown as FollowUpRepository,
    eligibility as unknown as EligibilityService,
  );
  return { service, repository, eligibility };
}

describe('FollowUpService', () => {
  it('una distrital suma los colegios y arma la página entre dos de ellos', async () => {
    const { service, repository } = setup();
    const result = await service.getFollowUp(CampaignOrigin.DISTRICT, 'd1', {
      page: 2,
      pageSize: 2,
    });
    expect(result).toMatchObject({
      eligible: 5,
      enrolled: 1,
      updated: 1,
      missing: 4,
      percentUpdated: 20,
      students: { total: 5, page: 2, pageSize: 2 },
    });
    // Página 2 de 2: el último de A y el primero de B.
    expect(repository.listStudents).toHaveBeenNthCalledWith(
      1,
      'tenant_aaaaaaaaaaaa',
      { origin: 'DISTRICT', id: 'd1' },
      expect.anything(),
      2,
      1,
    );
    expect(repository.listStudents).toHaveBeenNthCalledWith(
      2,
      'tenant_bbbbbbbbbbbb',
      { origin: 'DISTRICT', id: 'd1' },
      expect.anything(),
      0,
      1,
    );
    expect(result.students.items.map((s) => [s.lastNames, s.schoolName])).toEqual([
      ['a3', 'Colegio A'],
      ['b1', 'Colegio B'],
    ]);
  });

  it('responde 404 si la institucional no es de este colegio', async () => {
    const { service } = setup();
    const context = {
      correlationId: 'c',
      ip: '127.0.0.1',
      tenant: { id: 't', schemaName: 'tenant_aaaaaaaaaaaa', accessMode: 'NORMAL' as const },
    };
    await expect(
      runWithRequestContext(context, () =>
        service.getFollowUp(CampaignOrigin.INSTITUTIONAL, 'x', { page: 1, pageSize: 20 }),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('responde 404 si la distrital no existe', async () => {
    const { service, repository } = setup();
    repository.findDistrict.mockResolvedValue(null);
    await expect(service.getFollowUpXlsx(CampaignOrigin.DISTRICT, 'x', {})).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
